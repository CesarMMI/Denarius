using Denarius.Application.Shared;

namespace Denarius.Application.Transactions.CreateBatch;

public interface ICreateTransactionBatchUseCase : IUseCase<CreateTransactionBatchInput, Task<CreateTransactionBatchOutput>>
{
}
