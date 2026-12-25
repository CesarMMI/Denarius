namespace Denarius.Application.Transactions.CheckBatch;

/// <summary>The items of a batch that coincide with a registered transaction, by position.</summary>
public record CheckTransactionBatchOutput(IReadOnlyList<TransactionBatchDuplicateOutput> Duplicates);
