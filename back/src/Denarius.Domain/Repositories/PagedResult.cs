namespace Denarius.Domain.Repositories;

/// <summary>The items of one page, in order, and how many items meet the filters across every page.</summary>
public record PagedResult<T>(IReadOnlyList<T> Items, int Total)
{
    public PagedResult<TResult> Map<TResult>(Func<T, TResult> map) => new(Items.Select(map).ToList(), Total);
}
