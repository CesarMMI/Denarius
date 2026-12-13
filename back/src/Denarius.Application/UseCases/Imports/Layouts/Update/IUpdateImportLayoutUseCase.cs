using Denarius.Application.IO.Imports;

namespace Denarius.Application.UseCases.Imports.Layouts.Update;

public interface IUpdateImportLayoutUseCase : IUseCase<(Guid Id, ImportLayoutInput Input), Task<ImportLayoutOutput>>
{
}
