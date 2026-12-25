using Denarius.Application.Shared;

namespace Denarius.Application.Categories.Update;

public interface IUpdateCategoryUseCase : IUseCase<UpdateCategoryInput, Task<UpdateCategoryOutput>>
{
}
