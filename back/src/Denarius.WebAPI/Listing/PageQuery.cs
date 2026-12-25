using System.ComponentModel.DataAnnotations;
using Denarius.Application.Shared;

namespace Denarius.WebAPI.Listing;

/// <summary>
/// The <c>page</c> and <c>pageSize</c> query parameters of a paged list. Bound by <c>[FromQuery]</c>; out of range or
/// not an integer, the <c>[ApiController]</c> validation answers 400. A class with properties, so a missing one keeps its default.
/// </summary>
public class PageQuery
{
    [Range(1, int.MaxValue)]
    public int Page { get; set; } = 1;

    [Range(1, PageInput.MaxSize)]
    public int PageSize { get; set; } = PageInput.DefaultSize;

    public PageInput ToInput() => new(Page, PageSize);
}
