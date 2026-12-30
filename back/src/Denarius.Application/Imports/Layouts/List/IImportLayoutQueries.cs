using Denarius.Application.Shared;
using Denarius.Domain.Imports;

namespace Denarius.Application.Imports.Layouts.List;

public interface IImportLayoutQueries
{
    /// <summary>One page of the layouts, by name (pt-BR order), then creation time, and their total.</summary>
    Task<PagedResult<ImportLayout>> ListAsync(Page page);
}
