using Denarius.Application.Shared;

namespace Denarius.Application.Transactions.Create;

public interface ICreateTransactionUseCase : IUseCase<CreateTransactionInput, Task<CreateTransactionOutput>>
{
}
