namespace Denarius.Application.Transactions.List;

/// <summary>What <see cref="ITransactionQueries.ListAsync"/> filters and sorts by; every filter is optional and they combine with AND.</summary>
public record TransactionListQuery
{
    /// <summary>Already trimmed. Matches a part of the description, ignoring case and accents; <c>null</c> means no search.</summary>
    public string? Description { get; init; }

    /// <summary>Keeps transactions dated from this day on (inclusive).</summary>
    public DateOnly? From { get; init; }

    /// <summary>Keeps transactions dated up to this day (inclusive).</summary>
    public DateOnly? To { get; init; }

    public TransactionType Type { get; init; } = TransactionType.All;

    public Guid? CategoryId { get; init; }

    public Guid? AccountId { get; init; }

    public TransactionOrderField SortBy { get; init; } = TransactionOrderField.Date;

    public bool Ascending { get; init; }
}
