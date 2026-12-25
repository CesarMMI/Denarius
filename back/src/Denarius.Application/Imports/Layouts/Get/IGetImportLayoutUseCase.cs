using Denarius.Application.Shared;

namespace Denarius.Application.Imports.Layouts.Get;

public interface IGetImportLayoutUseCase : IUseCase<Guid, Task<ImportLayoutOutput>>
{
}
