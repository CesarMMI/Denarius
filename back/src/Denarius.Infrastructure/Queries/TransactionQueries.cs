using System.Linq.Expressions;
using Denarius.Application.Shared;
using Denarius.Application.Transactions;
using Denarius.Application.Transactions.List;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Queries;

public class TransactionQueries(DenariusDbContext context) : ITransactionQueries
{
    public async Task<PagedResult<Transaction>> ListAsync(TransactionListQuery query, Page page)
    {
        var transactions = context.Set<Transaction>().AsNoTracking();

        var description = query.Description;
        if (!string.IsNullOrWhiteSpace(description))
            transactions = transactions.Where(t => EF.Functions.Unaccent(t.Description.Value).ToLower().Contains(EF.Functions.Unaccent(description).ToLower()));

        if (query.From is { } from)
            transactions = transactions.Where(t => t.Date >= from);

        if (query.To is { } to)
            transactions = transactions.Where(t => t.Date <= to);

        transactions = query.Type switch
        {
            TransactionType.In => transactions.Where(t => t.Value.Amount > 0),
            TransactionType.Out => transactions.Where(t => t.Value.Amount < 0),
            _ => transactions
        };

        if (query.CategoryId is { } categoryId)
            transactions = transactions.Where(t => t.CategoryId == categoryId);

        if (query.AccountId is { } accountId)
            transactions = transactions.Where(t => t.AccountId == accountId);

        if (query.SortBy == TransactionOrderField.CategoryName)
            return await ListOrderedByNameAsync(transactions, context.Set<Category>().Select(c => new Named { Id = c.Id, Name = c.Name.Value }), t => t.CategoryId, query.Ascending, page);

        if (query.SortBy == TransactionOrderField.AccountName)
            return await ListOrderedByNameAsync(transactions, context.Set<Account>().Select(a => new Named { Id = a.Id, Name = a.Name.Value }), t => t.AccountId, query.Ascending, page);

        var ordered = query.SortBy switch
        {
            TransactionOrderField.Date => transactions.OrderBy(t => t.Date, query.Ascending),
            TransactionOrderField.Value => transactions.OrderBy(t => t.Value.Amount, query.Ascending),
            _ => transactions.OrderBy(t => EF.Functions.Collate(t.Description.Value, DenariusDbContext.PortugueseCollation), query.Ascending)
        };

        // Ties fall back to the most recent; ordering by date, they follow its direction. The id makes the order total.
        ordered = query.SortBy == TransactionOrderField.Date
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
}
