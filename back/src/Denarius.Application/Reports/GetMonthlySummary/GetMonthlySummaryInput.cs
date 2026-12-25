using Denarius.Application.Shared;

namespace Denarius.Application.Reports.GetMonthlySummary;

public record GetMonthlySummaryInput
{
    /// <summary>The month to summarize; the current month when null.</summary>
    public YearMonth? Month { get; init; }
}
