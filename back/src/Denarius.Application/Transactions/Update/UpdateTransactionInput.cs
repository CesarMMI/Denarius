using System.Text.Json.Serialization;

namespace Denarius.Application.Transactions.Update;

public record UpdateTransactionInput
{
    /// <summary>Comes from the route, never from the body.</summary>
    [JsonIgnore]
    public Guid Id { get; init; }

    public string? Description { get; init; }
    /// <summary>The day and time as written; the offset, if any, is ignored (see <c>Transaction.ValidateDate</c>).</summary>
    public DateTimeOffset Date { get; init; }
    public decimal Value { get; init; }
    public Guid CategoryId { get; init; }
    public Guid AccountId { get; init; }

    public UpdateTransactionInput(string? description, DateTimeOffset date, decimal value, Guid categoryId, Guid accountId)
    {
        Description = description;
        Date = date;
        Value = value;
        CategoryId = categoryId;
        AccountId = accountId;
    }
}
