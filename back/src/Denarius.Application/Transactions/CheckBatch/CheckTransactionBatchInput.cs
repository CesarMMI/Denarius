namespace Denarius.Application.Transactions.CheckBatch;

/// <summary>The transactions to compare with the registered ones, without registering anything.</summary>
public record CheckTransactionBatchInput(IReadOnlyList<CheckTransactionBatchItemInput?>? Items);

/// <summary>
/// What a duplicate is compared by. Nullable, so that a missing value is told apart from a zero.
/// The date's day is the one written; the offset, if any, is ignored.
/// </summary>
public record CheckTransactionBatchItemInput(Guid? AccountId, DateTimeOffset? Date, decimal? Value);
