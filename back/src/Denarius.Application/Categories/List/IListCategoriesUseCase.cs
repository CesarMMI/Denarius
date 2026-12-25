using Denarius.Application.Shared;

namespace Denarius.Application.Categories.List;

public interface IListCategoriesUseCase : IUseCase<ListCategoriesInput, Task<PagedOutput<CategoryOutput>>>
{
}
