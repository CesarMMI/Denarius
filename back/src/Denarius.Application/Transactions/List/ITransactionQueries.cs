using Denarius.Application.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Transactions.List;

public interface ITransactionQueries
{
    /// <summary>One page of the transactions that meet every filter of the query, in the order it asks for, and their total.</summary>
    Task<PagedResult<Transaction>> ListAsync(TransactionListQuery query, Page page);
}
