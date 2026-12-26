using Denarius.Domain.Shared;

namespace Denarius.Infrastructure.Persistence;

public class UnitOfWork(DenariusDbContext context) : IUnitOfWork
{
    public Task SaveChangesAsync() => context.SaveChangesAsync();

    public async Task ExecuteInTransactionAsync(Func<Task> work)
    {
        // Disposing a transaction that was not committed rolls it back.
        await using var transaction = await context.Database.BeginTransactionAsync();
        await work();
        await transaction.CommitAsync();
    }
}
