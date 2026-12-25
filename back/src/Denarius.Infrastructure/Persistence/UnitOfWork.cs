using Denarius.Domain.Shared;

namespace Denarius.Infrastructure.Persistence;

public class UnitOfWork(DenariusDbContext context) : IUnitOfWork
{
    public Task SaveChangesAsync() => context.SaveChangesAsync();
}
