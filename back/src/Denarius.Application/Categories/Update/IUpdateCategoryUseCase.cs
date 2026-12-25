using Denarius.Application.Shared;

namespace Denarius.Application.Categories.Update;

public interface IUpdateCategoryUseCase : IUseCase<(Guid Id, UpdateCategoryInput Input), Task<CategoryOutput>>
{
}
