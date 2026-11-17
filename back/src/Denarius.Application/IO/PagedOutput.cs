using Denarius.Domain.Repositories;

namespace Denarius.Application.IO;

/// <summary>One page of a list: its items, in order, and how many items meet the filters across every page.</summary>
public record PagedOutput<T>(IReadOnlyList<T> Items, int Total)
{
    public static PagedOutput<T> From<TSource>(PagedResult<TSource> result, Func<TSource, T> map) =>
        new(result.Items.Select(map).ToList(), result.Total);
}
