using Denarius.Domain.Shared;
using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Repositories;

public class Repository<T>(DenariusDbContext context) : IRepository<T> where T : Entity
{
    protected readonly DenariusDbContext Context = context;

    public async Task<T?> GetByIdAsync(Guid id) => await Context.Set<T>().FindAsync(id);

    public async Task<bool> ExistsAsync(Guid id) => await Context.Set<T>().AnyAsync(e => e.Id == id);

    public async Task<IReadOnlySet<Guid>> GetExistingIdsAsync(IReadOnlyCollection<Guid> ids)
    {
        var existing = await Context.Set<T>().AsNoTracking().Where(e => ids.Contains(e.Id)).Select(e => e.Id).ToListAsync();

        return existing.ToHashSet();
    }

    public async Task AddAsync(T entity) => await Context.Set<T>().AddAsync(entity);

    public Task DeleteAsync(T entity)
    {
        Context.Set<T>().Remove(entity);
        return Task.CompletedTask;
    }
}
