using Denarius.Application.Shared;

namespace Denarius.Application.Reports.GetExpensesByCategory;

public interface IGetExpensesByCategoryUseCase : IUseCase<GetExpensesByCategoryInput, Task<GetExpensesByCategoryOutput>>
{
}
