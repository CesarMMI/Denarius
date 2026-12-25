using System.ComponentModel.DataAnnotations;
using Denarius.Application.Shared;

namespace Denarius.Application.Reports.GetIncomeVsExpense;

public record GetIncomeVsExpenseInput
{
    /// <summary>The last month of the series; the current month when null.</summary>
    public YearMonth? Month { get; init; }

    /// <summary>How many months the series covers; out of range, the request is refused before the use case runs.</summary>
    [Range(1, 24)]
    public int Months { get; init; } = 12;
}
