using Denarius.Application.Shared;

namespace Denarius.Application.Reports.ListMonthlyTransactions;

public interface IListMonthlyTransactionsUseCase : IUseCase<ListMonthlyTransactionsInput, Task<IEnumerable<ListMonthlyTransactionsItemOutput>>>
{
}
