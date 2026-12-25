using Denarius.Application.Shared;

namespace Denarius.Application.Transactions.List;

public record ListTransactionsInput : PageInput
{
    public string? Description { get; init; }
    public DateTime? DateRef { get; init; }
    public Guid? CategoryId { get; init; }
    public Guid? AccountId { get; init; }
    public TransactionType Type { get; init; } = TransactionType.All;
    public TransactionOrderField OrderBy { get; init; } = TransactionOrderField.Date;
    public bool Asc { get; init; }
}
