namespace Denarius.Application.IO.Transactions;

public record UpdateTransactionInput
{
    public string? Description { get; init; }
    public DateTime Date { get; init; }
    public decimal Value { get; init; }
    public Guid CategoryId { get; init; }
    public Guid AccountId { get; init; }

    public UpdateTransactionInput(string? description, DateTime date, decimal value, Guid categoryId, Guid accountId)
    {
        Description = description;
        Date = date;
        Value = value;
        CategoryId = categoryId;
        AccountId = accountId;
    }
}
