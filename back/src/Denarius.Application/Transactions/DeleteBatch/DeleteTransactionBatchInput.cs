namespace Denarius.Application.Transactions.DeleteBatch;

/// <summary>
/// The transactions to delete, by id. The ids come as text so that every malformed one is reported, and not only the
/// first, which is what a <see cref="Guid"/> in the body would give.
/// </summary>
public record DeleteTransactionBatchInput(IReadOnlyList<string?>? Ids);
