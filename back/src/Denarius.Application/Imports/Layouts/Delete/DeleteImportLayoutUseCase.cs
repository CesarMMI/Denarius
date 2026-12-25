using Denarius.Application.Shared;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;

namespace Denarius.Application.Imports.Layouts.Delete;

internal class DeleteImportLayoutUseCase(IImportLayoutRepository layoutRepository, IUnitOfWork unitOfWork) : IDeleteImportLayoutUseCase
{
    public async Task Execute(DeleteImportLayoutInput input)
    {
        var layout = await layoutRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Layout de importação não encontrado.");

        await layoutRepository.DeleteAsync(layout);
        await unitOfWork.SaveChangesAsync();
    }
}
