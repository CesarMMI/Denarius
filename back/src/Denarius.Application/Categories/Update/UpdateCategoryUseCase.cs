using Denarius.Application.Shared;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;

namespace Denarius.Application.Categories.Update;

internal class UpdateCategoryUseCase(ICategoryRepository categoryRepository, IUnitOfWork unitOfWork) : IUpdateCategoryUseCase
{
    public async Task<UpdateCategoryOutput> Execute(UpdateCategoryInput input)
    {
        var category = await categoryRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Categoria não encontrada.");

        category.Update(new Name(input.Name), new Color(input.Color));

        await categoryRepository.UpdateAsync(category);
        await unitOfWork.SaveChangesAsync();

        return new UpdateCategoryOutput(category);
    }
}
