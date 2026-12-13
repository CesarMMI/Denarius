using Denarius.Application.IO.Imports;

namespace Denarius.Application.UseCases.Imports.Layouts.Get;

public interface IGetImportLayoutUseCase : IUseCase<Guid, Task<ImportLayoutOutput>>
{
}
