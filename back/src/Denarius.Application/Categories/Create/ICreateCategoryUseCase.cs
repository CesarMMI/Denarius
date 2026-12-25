using Denarius.Application.Shared;

namespace Denarius.Application.Categories.Create;

public interface ICreateCategoryUseCase : IUseCase<CreateCategoryInput, Task<CreateCategoryOutput>>
{
}
