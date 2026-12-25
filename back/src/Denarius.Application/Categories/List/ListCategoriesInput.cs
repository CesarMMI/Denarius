using Denarius.Application.Shared;

namespace Denarius.Application.Categories.List;

public record ListCategoriesInput
{
    public string? Name { get; init; }
    public bool? WithTransaction { get; init; }
    public DateTime? DateRef { get; init; }
    public CategoryOrderField OrderBy { get; init; }
    public bool Ascending { get; init; }
    public PageInput Page { get; init; }

    public ListCategoriesInput(string? name, bool? withTransaction, DateTime? dateRef, CategoryOrderField orderBy = CategoryOrderField.Name, bool ascending = true, PageInput? page = null)
    {
        Name = name;
        WithTransaction = withTransaction;
        DateRef = dateRef;
        OrderBy = orderBy;
        Ascending = ascending;
        Page = page ?? new PageInput();
    }
}
