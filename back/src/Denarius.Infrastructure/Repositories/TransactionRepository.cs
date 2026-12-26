using System.Linq.Expressions;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Repositories;

public class TransactionRepository(DenariusDbContext context) : Repository<Transaction>(context), ITransactionRepository
{
    public async Task<IReadOnlyList<Transaction>> ListForDuplicateCheckAsync(IReadOnlyCollection<Guid> accountIds, DateOnly from, DateOnly to, IReadOnlyCollection<decimal> values)
    {
        return await Context.Set<Transaction>()
            .AsNoTracking()
            .Where(t => accountIds.Contains(t.AccountId) && t.Date >= from && t.Date <= to && values.Contains(t.Value.Amount))
            .OrderBy(t => t.CreatedAt)
            .ThenById(t => t.Id)
            .ToListAsync();
    }

    public async Task<int> DeleteByIdsAsync(IReadOnlyCollection<Guid> ids)
    {
        return await Context.Set<Transaction>().Where(t => ids.Contains(t.Id)).ExecuteDeleteAsync();
    }

    public async Task DeleteByAccountIdAsync(Guid accountId)
    {
        await Context.Set<Transaction>().Where(t => t.AccountId == accountId).ExecuteDeleteAsync();
    }

    public async Task MoveToAccountAsync(Guid accountId, Guid destinationId)
    {
        var updatedAt = DateTime.UtcNow;

        await Context.Set<Transaction>()
            .Where(t => t.AccountId == accountId)
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(t => t.AccountId, destinationId)
                .SetProperty(t => t.UpdatedAt, updatedAt));
    }

    public async Task DeleteByCategoryIdAsync(Guid categoryId)
    {
        await Context.Set<Transaction>().Where(t => t.CategoryId == categoryId).ExecuteDeleteAsync();
    }

    public async Task MoveToCategoryAsync(Guid categoryId, Guid destinationId)
    {
        var updatedAt = DateTime.UtcNow;

        await Context.Set<Transaction>()
            .Where(t => t.CategoryId == categoryId)
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(t => t.CategoryId, destinationId)
                .SetProperty(t => t.UpdatedAt, updatedAt));
    }

    public async Task<PagedResult<Transaction>> ListAsync(TransactionListQuery query, Page page)
    {
        var transactions = Context.Set<Transaction>().AsNoTracking();

        var description = query.Description;
        if (!string.IsNullOrWhiteSpace(description))
            transactions = transactions.Where(t => EF.Functions.Unaccent(t.Description.Value).ToLower().Contains(EF.Functions.Unaccent(description).ToLower()));

        if (query.From is { } from)
            transactions = transactions.Where(t => t.Date >= from);

        if (query.To is { } to)
            transactions = transactions.Where(t => t.Date <= to);

        transactions = query.Type switch
        {
            TransactionKind.In => transactions.Where(t => t.Value.Amount > 0),
            TransactionKind.Out => transactions.Where(t => t.Value.Amount < 0),
            _ => transactions
        };

        if (query.CategoryId is { } categoryId)
            transactions = transactions.Where(t => t.CategoryId == categoryId);

        if (query.AccountId is { } accountId)
            transactions = transactions.Where(t => t.AccountId == accountId);

        if (query.SortBy == TransactionSortField.CategoryName)
            return await ListOrderedByNameAsync(transactions, Context.Set<Category>().Select(c => new Named { Id = c.Id, Name = c.Name.Value }), t => t.CategoryId, query.Ascending, page);

        if (query.SortBy == TransactionSortField.AccountName)
            return await ListOrderedByNameAsync(transactions, Context.Set<Account>().Select(a => new Named { Id = a.Id, Name = a.Name.Value }), t => t.AccountId, query.Ascending, page);

        var ordered = query.SortBy switch
        {
            TransactionSortField.Date => transactions.OrderBy(t => t.Date, query.Ascending),
            TransactionSortField.Value => transactions.OrderBy(t => t.Value.Amount, query.Ascending),
            _ => transactions.OrderBy(t => EF.Functions.Collate(t.Description.Value, DenariusDbContext.PortugueseCollation), query.Ascending)
        };

        // Ties fall back to the most recent; ordering by date, they follow its direction. The id makes the order total.
        ordered = query.SortBy == TransactionSortField.Date
            ? ordered.ThenBy(t => t.CreatedAt, query.Ascending)
            : ordered.ThenByDescending(t => t.Date).ThenByDescending(t => t.CreatedAt);

        return await ordered.ThenById(t => t.Id).ToPagedResultAsync(page);
    }

    private sealed class Named
    {
        public Guid Id { get; init; }
        public string Name { get; init; } = "";
    }

    /// <summary>Orders by the name of the related entity (category or account), joining it only for this order.</summary>
    private static async Task<PagedResult<Transaction>> ListOrderedByNameAsync(
        IQueryable<Transaction> transactions,
        IQueryable<Named> related,
        Expression<Func<Transaction, Guid>> foreignKey,
        bool ascending,
        Page page)
    {
        var withName = transactions.Join(related, foreignKey, r => r.Id, (t, r) => new { Transaction = t, r.Name });

        // Ties fall back to the most recent, then to the id.
        return await withName
            .OrderBy(x => EF.Functions.Collate(x.Name, DenariusDbContext.PortugueseCollation), ascending)
            .ThenByDescending(x => x.Transaction.Date)
            .ThenByDescending(x => x.Transaction.CreatedAt)
            .ThenById(x => x.Transaction.Id)
            .Select(x => x.Transaction)
            .ToPagedResultAsync(page);
    }

    public async Task<bool> ExistsByCategoryIdAsync(Guid categoryId)
    {
        return await Context.Set<Transaction>().AnyAsync(t => t.CategoryId == categoryId);
    }

    public async Task<bool> ExistsByAccountIdAsync(Guid accountId)
    {
        return await Context.Set<Transaction>().AnyAsync(t => t.AccountId == accountId);
    }

    public async Task<IEnumerable<(int Year, int Month, decimal Income, decimal Expense)>> SumByMonthAsync(DateOnly from, DateOnly to)
    {
        var totals = await DatedBetween(from, to)
            .GroupBy(t => new { t.Date.Year, t.Date.Month })
            .Select(g => new
            {
                g.Key.Year,
                g.Key.Month,
                Income = g.Sum(t => t.Value.Amount > 0 ? t.Value.Amount : 0),
                Expense = -g.Sum(t => t.Value.Amount < 0 ? t.Value.Amount : 0)
            })
            .ToListAsync();

        return totals.Select(t => (t.Year, t.Month, t.Income, t.Expense)).ToList();
    }

    public async Task<IEnumerable<(Category Category, decimal Expense)>> SumExpensesByCategoryAsync(DateOnly from, DateOnly to)
    {
        var expenses = await DatedBetween(from, to)
            .Where(t => t.Value.Amount < 0)
            .GroupBy(t => t.CategoryId)
            .Select(g => new { CategoryId = g.Key, Expense = -g.Sum(t => t.Value.Amount) })
            .Join(Context.Set<Category>(), e => e.CategoryId, c => c.Id, (e, c) => new { Category = c, e.Expense })
            .ToListAsync();

        return expenses.Select(e => (e.Category, e.Expense)).ToList();
    }

    public async Task<IEnumerable<(DateOnly Date, decimal Expense)>> SumExpensesByDayAsync(DateOnly from, DateOnly to)
    {
        var expenses = await DatedBetween(from, to)
            .Where(t => t.Value.Amount < 0)
            .GroupBy(t => t.Date)
            .Select(g => new { Date = g.Key, Expense = -g.Sum(t => t.Value.Amount) })
            .ToListAsync();

        return expenses.Select(e => (e.Date, e.Expense)).ToList();
    }

    public async Task<IEnumerable<(Transaction Transaction, Category Category)>> GetWithCategoryAsync(DateOnly from, DateOnly to)
    {
        var transactions = await DatedBetween(from, to)
            .Join(Context.Set<Category>(), t => t.CategoryId, c => c.Id, (t, c) => new { Transaction = t, Category = c })
            .ToListAsync();

        return transactions.Select(t => (t.Transaction, t.Category)).ToList();
    }

    private IQueryable<Transaction> DatedBetween(DateOnly from, DateOnly to) =>
        Context.Set<Transaction>().AsNoTracking().Where(t => t.Date >= from && t.Date <= to);
}
