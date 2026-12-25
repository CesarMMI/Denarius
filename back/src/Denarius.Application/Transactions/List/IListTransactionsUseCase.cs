using Denarius.Application.Shared;

namespace Denarius.Application.Transactions.List;

public interface IListTransactionsUseCase : IUseCase<ListTransactionsInput, Task<PagedOutput<TransactionOutput>>>
{
}
