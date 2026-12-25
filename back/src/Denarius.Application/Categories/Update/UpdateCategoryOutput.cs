using Denarius.Domain.Categories;

namespace Denarius.Application.Categories.Update;

/// <summary>The category updated, with only what is its own: what comes from the transactions is in the list.</summary>
public record UpdateCategoryOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Name { get; init; }
    public string Color { get; init; }

    public UpdateCategoryOutput(Category category)
    {
        Id = category.Id;
        CreatedAt = category.CreatedAt;
        UpdatedAt = category.UpdatedAt;
        Name = category.Name.Value;
        Color = category.Color.HexCode;
    }
}
