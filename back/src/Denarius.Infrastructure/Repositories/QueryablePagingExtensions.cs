using Denarius.Domain.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Repositories;

public static class QueryablePagingExtensions
{
    /// <summary>
    /// Counts the items of an already filtered and ordered query and reads one page of it, both in the database.
    /// A page after the last one is empty and does not read any item.
    /// </summary>
    public static async Task<PagedResult<T>> ToPagedResultAsync<T>(this IQueryable<T> query, Page page)
    {
        var total = await query.CountAsync();

        // Below the total, the offset fits in an int.
        if (page.Offset >= total)
            return new PagedResult<T>([], total);

        var items = await query.Skip((int)page.Offset).Take(page.Size).ToListAsync();

        return new PagedResult<T>(items, total);
    }
}
