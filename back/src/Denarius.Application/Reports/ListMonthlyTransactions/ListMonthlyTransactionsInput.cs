using Denarius.Application.Shared;

namespace Denarius.Application.Reports.ListMonthlyTransactions;

public record ListMonthlyTransactionsInput
{
    /// <summary>The month to list; the current month when null.</summary>
    public YearMonth? Month { get; init; }
}
