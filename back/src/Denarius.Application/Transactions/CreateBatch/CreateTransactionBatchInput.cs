using Denarius.Application.Transactions.Create;

namespace Denarius.Application.Transactions.CreateBatch;

/// <summary>The transactions to register at once, all or none. Each item has the fields and rules of <see cref="CreateTransactionInput"/>.</summary>
public record CreateTransactionBatchInput(IReadOnlyList<CreateTransactionInput?>? Items);
