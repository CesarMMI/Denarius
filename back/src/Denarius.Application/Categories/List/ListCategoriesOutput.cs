using Denarius.Application.Shared;
using Denarius.Domain.Categories;

namespace Denarius.Application.Categories.List;

public record ListCategoriesOutput(IReadOnlyList<ListCategoriesItemOutput> Items, int Total) : PagedOutput<ListCategoriesItemOutput>(Items, Total);

public record ListCategoriesItemOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Name { get; init; }
    public string Color { get; init; }
    public int TransactionCount { get; init; }
    public decimal Balance { get; init; }
    public bool CanDelete { get; init; }

    public ListCategoriesItemOutput(Category category, int transactionCount, decimal balance, bool canDelete)
    {
        Id = category.Id;
        CreatedAt = category.CreatedAt;
        UpdatedAt = category.UpdatedAt;
        Name = category.Name.Value;
        Color = category.Color.HexCode;
        TransactionCount = transactionCount;
        Balance = balance;
        CanDelete = canDelete;
    }
}
