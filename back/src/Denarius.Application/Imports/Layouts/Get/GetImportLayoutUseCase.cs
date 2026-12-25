using Denarius.Application.Shared;
using Denarius.Domain.Imports;

namespace Denarius.Application.Imports.Layouts.Get;

internal class GetImportLayoutUseCase(IImportLayoutRepository layoutRepository) : IGetImportLayoutUseCase
{
    public async Task<ImportLayoutOutput> Execute(Guid input)
    {
        var layout = await layoutRepository.GetByIdAsync(input)
            ?? throw new NotFoundException("Layout de importação não encontrado.");

        return new ImportLayoutOutput(layout);
    }
}
