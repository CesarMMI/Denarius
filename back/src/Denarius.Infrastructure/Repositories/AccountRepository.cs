using Denarius.Domain.Accounts;
using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Repositories;

public class AccountRepository(DenariusDbContext context) : Repository<Account>(context), IAccountRepository
{
    // The interpolated ids are sent as parameters.
    public Task LockForDeletionAsync(Guid id, Guid? destinationId) => DeletionLock.TakeAsync(
        id,
        destinationId,
        deleted => Context.Database.ExecuteSqlAsync($"""SELECT 1 FROM "Accounts" WHERE "Id" = {deleted} FOR UPDATE"""),
        destination => Context.Database.ExecuteSqlAsync($"""SELECT 1 FROM "Accounts" WHERE "Id" = {destination} FOR KEY SHARE"""));
}
