using Denarius.Application.Shared;

namespace Denarius.Application.Reports.GetCumulativeExpenseComparison;

public interface IGetCumulativeExpenseComparisonUseCase : IUseCase<GetCumulativeExpenseComparisonInput, Task<GetCumulativeExpenseComparisonOutput>>
{
}
