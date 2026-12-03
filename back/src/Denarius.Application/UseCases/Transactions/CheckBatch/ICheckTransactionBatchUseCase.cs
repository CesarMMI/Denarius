using Denarius.Application.IO.Transactions;

namespace Denarius.Application.UseCases.Transactions.CheckBatch;

public interface ICheckTransactionBatchUseCase : IUseCase<CheckTransactionBatchInput, Task<TransactionBatchDuplicatesOutput>>
{
}
