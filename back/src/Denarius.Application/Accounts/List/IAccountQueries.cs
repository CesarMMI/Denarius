using Denarius.Application.Shared;

namespace Denarius.Application.Accounts.List;

public interface IAccountQueries
{
    /// <summary>One page of the accounts that meet every filter of the query, with their balances, in the order it asks for, and their total.</summary>
    Task<PagedResult<AccountBalances>> ListWithBalancesAsync(AccountListQuery query, Page page);
}
