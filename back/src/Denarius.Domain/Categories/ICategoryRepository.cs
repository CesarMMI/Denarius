using Denarius.Domain.Shared;

namespace Denarius.Domain.Categories;

public interface ICategoryRepository : IRepository<Category>
{
    /// <summary>One page of the categories that meet every filter of the query, with their use, in the order it asks for, and their total.</summary>
    Task<PagedResult<CategoryUsage>> ListWithUsageAsync(CategoryListQuery query, Page page);

    /// <summary>
    /// Until the end of the database transaction, nobody else uses or deletes the category, and nobody deletes the destination,
    /// when there is one. An id with no category is ignored.
    /// </summary>
    Task LockForDeletionAsync(Guid id, Guid? destinationId);
}
