using Denarius.Domain.Categories;

namespace Denarius.Application.Categories;

public record CategoryOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; private set; }
    public string Name { get; private set; }
    public string Color { get; private set; }
    public int TransactionCount { get; private set; }
    public decimal Balance { get; private set; }
    public bool CanDelete { get; private set; }

    public CategoryOutput(Category category, int transactionCount = 0, decimal balance = 0, bool canDelete = true)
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
