using Denarius.Application.Shared;

namespace Denarius.Application.Reports;

/// <summary>The money in and out of a month, both as positive amounts.</summary>
public record MonthTotals(YearMonth Month, decimal Income, decimal Expense);
