using Denarius.Application.Shared;

namespace Denarius.Application.Transactions.DeleteBatch;

public interface IDeleteTransactionBatchUseCase : IUseCase<DeleteTransactionBatchInput, Task<TransactionBatchDeleteOutput>>
{
}
