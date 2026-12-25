namespace Denarius.Application.Transactions.DeleteBatch;

/// <summary>How many transactions a batch deleted: the ids that had none are not counted.</summary>
public record TransactionBatchDeleteOutput(int Deleted);
