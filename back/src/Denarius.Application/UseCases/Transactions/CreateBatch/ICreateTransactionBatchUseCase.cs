using Denarius.Application.IO.Transactions;

namespace Denarius.Application.UseCases.Transactions.CreateBatch;

public interface ICreateTransactionBatchUseCase : IUseCase<CreateTransactionBatchInput, Task<TransactionBatchOutput>>
{
}
