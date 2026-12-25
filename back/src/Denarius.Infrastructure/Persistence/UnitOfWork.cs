using Denarius.Domain.Shared;

namespace Denarius.Infrastructure.Persistence;

public class UnitOfWork(DenariusDbContext context) : IUnitOfWork
{
    public void SaveChanges() => context.SaveChanges();

    public Task SaveChangesAsync() => context.SaveChangesAsync();
}
