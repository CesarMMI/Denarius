namespace Denarius.Application.IO.Transactions;

/// <summary>The items of a batch that coincide with a registered transaction, by position.</summary>
public record TransactionBatchDuplicatesOutput(IReadOnlyList<TransactionBatchDuplicateOutput> Duplicates);

/// <summary>The item at <paramref name="Index"/> (from 0) coincides with the registered transaction <paramref name="TransactionId"/>.</summary>
public record TransactionBatchDuplicateOutput(int Index, Guid TransactionId, string? Description);
