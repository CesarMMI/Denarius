using System.Linq.Expressions;

namespace Denarius.Infrastructure.Repositories;

public static class QueryableOrderingExtensions
{
    public static IOrderedQueryable<T> OrderBy<T, TKey>(this IQueryable<T> query, Expression<Func<T, TKey>> key, bool ascending) =>
        ascending ? query.OrderBy(key) : query.OrderByDescending(key);

    public static IOrderedQueryable<T> ThenBy<T, TKey>(this IOrderedQueryable<T> query, Expression<Func<T, TKey>> key, bool ascending) =>
        ascending ? query.ThenBy(key) : query.ThenByDescending(key);

    /// <summary>The last tie-break of every list: the identifier, ascending in any direction, so the order is total.</summary>
    public static IOrderedQueryable<T> ThenById<T>(this IOrderedQueryable<T> query, Expression<Func<T, Guid>> id) =>
        query.ThenBy(id);
}
