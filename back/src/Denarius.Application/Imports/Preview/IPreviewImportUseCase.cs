using Denarius.Application.Shared;

namespace Denarius.Application.Imports.Preview;

public interface IPreviewImportUseCase : IUseCase<ImportPreviewInput, Task<ImportPreviewOutput>>
{
}
