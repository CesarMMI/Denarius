using Denarius.Domain.Categories;

namespace Denarius.Application.Categories.Create;

/// <summary>The category created, with only what is its own: what comes from the transactions is in the list.</summary>
public record CreateCategoryOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Name { get; init; }
    public string Color { get; init; }

    public CreateCategoryOutput(Category category)
    {
        Id = category.Id;
        CreatedAt = category.CreatedAt;
        UpdatedAt = category.UpdatedAt;
        Name = category.Name.Value;
        Color = category.Color.HexCode;
    }
}
