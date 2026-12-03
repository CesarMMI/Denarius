namespace Denarius.Application.IO.Transactions;

/// <summary>The transactions to compare with the registered ones, without registering anything.</summary>
public record CheckTransactionBatchInput(IReadOnlyList<CheckTransactionBatchItemInput?>? Items);

/// <summary>What a duplicate is compared by. Nullable, so that a missing value is told apart from a zero.</summary>
public record CheckTransactionBatchItemInput(Guid? AccountId, DateTime? Date, decimal? Value);
