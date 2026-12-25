using Denarius.Application.Shared;

namespace Denarius.Application.Transactions.Update;

public interface IUpdateTransactionUseCase : IUseCase<UpdateTransactionInput, Task<UpdateTransactionOutput>>
{
}
