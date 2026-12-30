using Denarius.Application.Categories.List;
using Denarius.Application.Shared;
using Denarius.Domain.Categories;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Queries;

public class CategoryQueries(DenariusDbContext context) : ICategoryQueries
{
    public async Task<PagedResult<CategoryUsage>> ListWithUsageAsync(CategoryListQuery query, Page page)
    {
        var categories = context.Set<Category>().AsNoTracking();

        var name = query.Name;
        if (!string.IsNullOrWhiteSpace(name))
            categories = categories.Where(c => EF.Functions.Unaccent(c.Name.Value).ToLower().Contains(EF.Functions.Unaccent(name).ToLower()));

        var transactions = context.Set<Transaction>();
        var inRange = transactions.AsQueryable();
        if (query.From is { } from)
            inRange = inRange.Where(t => t.Date >= from);

        if (query.To is { } to)
            inRange = inRange.Where(t => t.Date <= to);

        // The count and the balance are correlated subqueries in the same command, so the filter by use and the
        // ordering by them run in the database too. Whether a category has transactions ignores the range.
        var withUsage = categories.Select(c => new
        {
            Category = c,
            TransactionCount = inRange.Count(t => t.CategoryId == c.Id),
            Balance = inRange.Where(t => t.CategoryId == c.Id).Sum(t => (decimal?)t.Value.Amount) ?? 0m,
            HasTransactions = transactions.Any(t => t.CategoryId == c.Id)
        });

        if (query.WithTransaction is { } withTransaction)
            withUsage = withTransaction ? withUsage.Where(x => x.TransactionCount > 0) : withUsage.Where(x => x.TransactionCount == 0);

        var ordered = query.SortBy switch
        {
            CategoryOrderField.TransactionCount => withUsage.OrderBy(x => x.TransactionCount, query.Ascending),
            CategoryOrderField.Balance => withUsage.OrderBy(x => x.Balance, query.Ascending),
            _ => withUsage.OrderBy(x => EF.Functions.Collate(x.Category.Name.Value, DenariusDbContext.PortugueseCollation), query.Ascending)
        };

        // Ties fall back to the name, then to the oldest category, whatever the direction, and last to the id.
        var rows = await ordered
            .ThenBy(x => EF.Functions.Collate(x.Category.Name.Value, DenariusDbContext.PortugueseCollation))
            .ThenBy(x => x.Category.CreatedAt)
            .ThenById(x => x.Category.Id)
            .ToPagedResultAsync(page);

        return rows.Map(x => new CategoryUsage(x.Category, x.TransactionCount, x.Balance, x.HasTransactions));
    }
}
