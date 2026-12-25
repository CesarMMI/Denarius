using System.ComponentModel.DataAnnotations;
using Denarius.Domain.Shared;

namespace Denarius.Application.Shared;

/// <summary>
/// The input of a paged list: the page asked for, besides the filters and the order of each list. Without one, a list returns
/// the first page with <see cref="DefaultSize"/> items; out of range, the request is refused before the use case runs.
/// </summary>
public abstract record PageInput
{
    public const int DefaultSize = Domain.Shared.Page.DefaultSize;
    public const int MaxSize = Domain.Shared.Page.MaxSize;

    [Range(1, int.MaxValue)]
    public int Page { get; init; } = 1;

    [Range(1, MaxSize)]
    public int PageSize { get; init; } = DefaultSize;

    public Page ToPage() => new(Page, PageSize);
}
