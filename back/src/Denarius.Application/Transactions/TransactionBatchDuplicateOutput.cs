namespace Denarius.Application.Transactions;

/// <summary>The item at <paramref name="Index"/> (from 0) coincides with the registered transaction <paramref name="TransactionId"/>.</summary>
public record TransactionBatchDuplicateOutput(int Index, Guid TransactionId, string? Description);
