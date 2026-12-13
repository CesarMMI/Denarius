using Denarius.Application.IO.Imports;

namespace Denarius.Application.UseCases.Imports.Preview;

public interface IPreviewImportUseCase : IUseCase<ImportPreviewInput, Task<ImportPreviewOutput>>
{
}
