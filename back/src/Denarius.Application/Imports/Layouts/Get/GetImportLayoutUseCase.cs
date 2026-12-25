using Denarius.Application.Shared;
using Denarius.Domain.Imports;

namespace Denarius.Application.Imports.Layouts.Get;

internal class GetImportLayoutUseCase(IImportLayoutRepository layoutRepository) : IGetImportLayoutUseCase
{
    public async Task<GetImportLayoutOutput> Execute(GetImportLayoutInput input)
    {
        var layout = await layoutRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Layout de importação não encontrado.");

        return new GetImportLayoutOutput(layout);
    }
}
