using Denarius.Domain.Imports;

namespace Denarius.Domain.Repositories;

public interface IImportLayoutRepository : IRepository<ImportLayout>
{
    /// <summary>One page of the layouts, by name (pt-BR order), then creation time, and their total.</summary>
    Task<PagedResult<ImportLayout>> ListAsync(Page page);
}
