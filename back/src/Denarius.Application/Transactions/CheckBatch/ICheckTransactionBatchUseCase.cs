using Denarius.Application.Shared;

namespace Denarius.Application.Transactions.CheckBatch;

public interface ICheckTransactionBatchUseCase : IUseCase<CheckTransactionBatchInput, Task<TransactionBatchDuplicatesOutput>>
{
}
