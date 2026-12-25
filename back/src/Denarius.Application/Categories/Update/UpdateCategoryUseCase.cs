using Denarius.Application.Shared;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;

namespace Denarius.Application.Categories.Update;

internal class UpdateCategoryUseCase(ICategoryRepository categoryRepository, IUnitOfWork unitOfWork) : IUpdateCategoryUseCase
{
    public async Task<CategoryOutput> Execute((Guid Id, UpdateCategoryInput Input) input)
    {
        var category = await categoryRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Categoria não encontrada.");

        category.Update(new Name(input.Input.Name), new Color(input.Input.Color));

        await categoryRepository.UpdateAsync(category);
        await unitOfWork.SaveChangesAsync();

        return new CategoryOutput(category);
    }
}
