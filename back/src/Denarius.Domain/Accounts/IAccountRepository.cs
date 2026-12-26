using Denarius.Domain.Shared;

namespace Denarius.Domain.Accounts;

public interface IAccountRepository : IRepository<Account>
{
    /// <summary>One page of the accounts that meet every filter of the query, with their balances, in the order it asks for, and their total.</summary>
    Task<PagedResult<AccountBalances>> ListWithBalancesAsync(AccountListQuery query, Page page);

    /// <summary>
    /// Until the end of the database transaction, nobody else uses or deletes the account, and nobody deletes the destination,
    /// when there is one. An id with no account is ignored.
    /// </summary>
    Task LockForDeletionAsync(Guid id, Guid? destinationId);
}
