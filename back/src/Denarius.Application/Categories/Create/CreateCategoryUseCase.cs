using Denarius.Domain.Categories;
using Denarius.Domain.Shared;

namespace Denarius.Application.Categories.Create;

internal class CreateCategoryUseCase(ICategoryRepository categoryRepository, IUnitOfWork unitOfWork) : ICreateCategoryUseCase
{
    public async Task<CreateCategoryOutput> Execute(CreateCategoryInput input)
    {
        var category = new Category(new Name(input.Name), new Color(input.Color));

        await categoryRepository.AddAsync(category);
        await unitOfWork.SaveChangesAsync();

        return new CreateCategoryOutput(category);
    }
}
