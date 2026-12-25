using Denarius.Application.Shared;

namespace Denarius.Application.Reports.GetMonthlySummary;

public interface IGetMonthlySummaryUseCase : IUseCase<GetMonthlySummaryInput, Task<GetMonthlySummaryOutput>>
{
}
