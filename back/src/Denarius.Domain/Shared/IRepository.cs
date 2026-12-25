namespace Denarius.Domain.Shared;

public interface IRepository<T> where T : Entity
{
    T? GetById(Guid id);
    Task<T?> GetByIdAsync(Guid id);
    Task<bool> ExistsAsync(Guid id);

    /// <summary>Of the given ids, the ones that exist.</summary>
    Task<IReadOnlySet<Guid>> GetExistingIdsAsync(IReadOnlyCollection<Guid> ids);

    void Add(T entity);
    Task AddAsync(T entity);

    void Update(T entity);
    Task UpdateAsync(T entity);

    void Delete(T entity);
    Task DeleteAsync(T entity);
}
