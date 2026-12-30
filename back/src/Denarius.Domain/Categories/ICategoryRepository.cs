using Denarius.Domain.Shared;

namespace Denarius.Domain.Categories;

public interface ICategoryRepository : IRepository<Category>
{
    /// <summary>
    /// Until the end of the database transaction, nobody else uses or deletes the category, and nobody deletes the destination,
    /// when there is one. An id with no category is ignored.
    /// </summary>
    Task LockForDeletionAsync(Guid id, Guid? destinationId);
}
