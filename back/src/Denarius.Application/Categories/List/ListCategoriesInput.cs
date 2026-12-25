using Denarius.Application.Shared;

namespace Denarius.Application.Categories.List;

public record ListCategoriesInput : PageInput
{
    public string? Name { get; init; }
    public bool? WithTransaction { get; init; }
    public DateTime? DateRef { get; init; }
    public CategoryOrderField OrderBy { get; init; } = CategoryOrderField.Name;
    public bool Asc { get; init; } = true;
}
