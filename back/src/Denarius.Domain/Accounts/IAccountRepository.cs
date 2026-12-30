using Denarius.Domain.Shared;

namespace Denarius.Domain.Accounts;

public interface IAccountRepository : IRepository<Account>
{
    /// <summary>
    /// Until the end of the database transaction, nobody else uses or deletes the account, and nobody deletes the destination,
    /// when there is one. An id with no account is ignored.
    /// </summary>
    Task LockForDeletionAsync(Guid id, Guid? destinationId);
}
