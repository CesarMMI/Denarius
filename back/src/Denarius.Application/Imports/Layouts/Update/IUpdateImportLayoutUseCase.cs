using Denarius.Application.Shared;

namespace Denarius.Application.Imports.Layouts.Update;

public interface IUpdateImportLayoutUseCase : IUseCase<(Guid Id, ImportLayoutInput Input), Task<ImportLayoutOutput>>
{
}
