using Denarius.Application.Shared;

namespace Denarius.Application.Imports.Layouts.List;

public interface IListImportLayoutsUseCase : IUseCase<PageInput, Task<PagedOutput<ImportLayoutOutput>>>
{
}
