namespace Denarius.Domain.Shared;

public interface IRepository<T> where T : Entity
{
    /// <summary>The entity, ready to be changed: the unit of work saves what changes in it.</summary>
    Task<T?> GetByIdAsync(Guid id);

    Task<bool> ExistsAsync(Guid id);

    /// <summary>Of the given ids, the ones that exist.</summary>
    Task<IReadOnlySet<Guid>> GetExistingIdsAsync(IReadOnlyCollection<Guid> ids);

    Task AddAsync(T entity);

    Task DeleteAsync(T entity);
}
