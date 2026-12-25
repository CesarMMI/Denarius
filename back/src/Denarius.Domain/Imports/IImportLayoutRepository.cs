using Denarius.Domain.Shared;

namespace Denarius.Domain.Imports;

public interface IImportLayoutRepository : IRepository<ImportLayout>
{
    /// <summary>One page of the layouts, by name (pt-BR order), then creation time, and their total.</summary>
    Task<PagedResult<ImportLayout>> ListAsync(Page page);
}
