using Denarius.Application.Exceptions;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Imports.Layouts.Delete;

internal class DeleteImportLayoutUseCase(IImportLayoutRepository layoutRepository, IUnitOfWork unitOfWork) : IDeleteImportLayoutUseCase
{
    public async Task Execute(Guid input)
    {
        var layout = await layoutRepository.GetByIdAsync(input)
            ?? throw new NotFoundException("Layout de importação não encontrado.");

        await layoutRepository.DeleteAsync(layout);
        await unitOfWork.SaveChangesAsync();
    }
}
