using Denarius.Domain.Transactions;

namespace Denarius.Application.Transactions.Create;

public record CreateTransactionOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Description { get; init; }
    public DateOnly Date { get; init; }
    public decimal Value { get; init; }
    public Guid CategoryId { get; init; }
    public Guid AccountId { get; init; }

    public CreateTransactionOutput(Transaction transaction)
    {
        Id = transaction.Id;
        CreatedAt = transaction.CreatedAt;
        UpdatedAt = transaction.UpdatedAt;
        Description = transaction.Description.Value;
        Date = transaction.Date;
        Value = transaction.Value.Amount;
        CategoryId = transaction.CategoryId;
        AccountId = transaction.AccountId;
    }
}
