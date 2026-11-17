using Denarius.Domain.Entities;

namespace Denarius.Domain.Repositories;

public interface IAccountRepository : IRepository<Account>
{
    /// <summary>One page of the accounts that meet every filter of the query, with their balances, in the order it asks for, and their total.</summary>
    Task<PagedResult<AccountBalances>> ListWithBalancesAsync(AccountListQuery query, Page page);
}
