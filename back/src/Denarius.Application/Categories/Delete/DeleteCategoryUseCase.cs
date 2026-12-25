using Denarius.Application.Shared;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Categories.Delete;

internal class DeleteCategoryUseCase(ICategoryRepository categoryRepository, ITransactionRepository transactionRepository, IUnitOfWork unitOfWork) : IDeleteCategoryUseCase
{
    public async Task Execute(DeleteCategoryInput input)
    {
        var category = await categoryRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Categoria não encontrada.");

        if (await transactionRepository.ExistsByCategoryIdAsync(input.Id))
            throw new DomainException("Não é possível excluir uma categoria que possui transações associadas.");

        await categoryRepository.DeleteAsync(category);
        await unitOfWork.SaveChangesAsync();
    }
}
