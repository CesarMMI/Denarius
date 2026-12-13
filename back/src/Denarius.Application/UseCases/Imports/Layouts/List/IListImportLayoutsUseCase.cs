using Denarius.Application.IO;
using Denarius.Application.IO.Imports;

namespace Denarius.Application.UseCases.Imports.Layouts.List;

public interface IListImportLayoutsUseCase : IUseCase<PageInput, Task<PagedOutput<ImportLayoutOutput>>>
{
}
