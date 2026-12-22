using Denarius.Application.IO.Transactions;

namespace Denarius.Application.UseCases.Transactions.DeleteBatch;

public interface IDeleteTransactionBatchUseCase : IUseCase<DeleteTransactionBatchInput, Task<TransactionBatchDeleteOutput>>
{
}
