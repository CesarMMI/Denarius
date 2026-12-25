using Denarius.Application.Shared;

namespace Denarius.Application.Transactions.Update;

public interface IUpdateTransactionUseCase : IUseCase<(Guid Id, UpdateTransactionInput Input), Task<TransactionOutput>>
{
}
