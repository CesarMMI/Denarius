using Denarius.Domain.Entities;

namespace Denarius.Domain.Repositories;

public interface IAccountRepository : IRepository<Account>
{
    /// <summary>The accounts that meet every filter of the query, with their balances, in the order it asks for.</summary>
    Task<IEnumerable<AccountBalances>> ListWithBalancesAsync(AccountListQuery query);
}
