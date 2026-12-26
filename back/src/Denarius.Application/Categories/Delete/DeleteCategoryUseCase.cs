using Denarius.Application.Shared;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Categories.Delete;

internal class DeleteCategoryUseCase(ICategoryRepository categoryRepository, ITransactionRepository transactionRepository, IUnitOfWork unitOfWork) : IDeleteCategoryUseCase
{
    public async Task Execute(DeleteCategoryInput input)
    {
        ValidateChoice(input);

        await unitOfWork.ExecuteInTransactionAsync(() => DeleteAsync(input));
    }

    /// <summary>What can be refused without reading anything.</summary>
    private static void ValidateChoice(DeleteCategoryInput input)
    {
        if (input.MoveTransactionsTo is not { } destinationId)
            return;

        if (input.DeleteTransactions)
            throw new AppException("Escolha só uma opção: excluir as transações ou movê-las.");

        if (destinationId == Guid.Empty)
            throw new AppException("A categoria de destino é obrigatória.");

        if (destinationId == input.Id)
            throw new AppException("A categoria de destino deve ser diferente da categoria excluída.");
    }

    private async Task DeleteAsync(DeleteCategoryInput input)
    {
        // Locks before looking, so that what is checked stays true until the end.
        await categoryRepository.LockForDeletionAsync(input.Id, input.MoveTransactionsTo);

        var category = await categoryRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Categoria não encontrada.");

        if (input.MoveTransactionsTo is { } destinationId)
        {
            // Not a NotFoundException: for a deletion, "not found" only says that the category to delete does not exist.
            if (!await categoryRepository.ExistsAsync(destinationId))
                throw new AppException("Categoria de destino não encontrada.");

            await transactionRepository.MoveToCategoryAsync(input.Id, destinationId);
        }
        else if (input.DeleteTransactions)
        {
            await transactionRepository.DeleteByCategoryIdAsync(input.Id);
        }
        else if (await transactionRepository.ExistsByCategoryIdAsync(input.Id))
        {
            throw new DomainException("Não é possível excluir uma categoria que possui transações associadas.");
        }

        await categoryRepository.DeleteAsync(category);
        await unitOfWork.SaveChangesAsync();
    }
}
