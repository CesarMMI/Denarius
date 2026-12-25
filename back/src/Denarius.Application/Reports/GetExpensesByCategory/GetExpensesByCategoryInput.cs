using Denarius.Application.Shared;

namespace Denarius.Application.Reports.GetExpensesByCategory;

public record GetExpensesByCategoryInput
{
    /// <summary>The month to break down; the current month when null.</summary>
    public YearMonth? Month { get; init; }
}
