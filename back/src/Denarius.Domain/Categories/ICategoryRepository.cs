using Denarius.Domain.Shared;

namespace Denarius.Domain.Categories;

public interface ICategoryRepository : IRepository<Category>
{
    /// <summary>One page of the categories that meet every filter of the query, with their use, in the order it asks for, and their total.</summary>
    Task<PagedResult<CategoryUsage>> ListWithUsageAsync(CategoryListQuery query, Page page);
}
