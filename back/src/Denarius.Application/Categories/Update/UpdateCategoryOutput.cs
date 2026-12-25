using Denarius.Domain.Categories;

namespace Denarius.Application.Categories.Update;

/// <summary>The category updated. Only the list reads the transactions: here the count and the balance are always zero, and <see cref="CanDelete"/> is always true.</summary>
public record UpdateCategoryOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Name { get; init; }
    public string Color { get; init; }
    public int TransactionCount { get; init; }
    public decimal Balance { get; init; }
    public bool CanDelete { get; init; } = true;

    public UpdateCategoryOutput(Category category)
    {
        Id = category.Id;
        CreatedAt = category.CreatedAt;
        UpdatedAt = category.UpdatedAt;
        Name = category.Name.Value;
        Color = category.Color.HexCode;
    }
}
