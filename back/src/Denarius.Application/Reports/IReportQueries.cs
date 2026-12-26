namespace Denarius.Application.Reports;

/// <summary>
/// What the reports read. Every query covers the transactions dated from day <c>from</c> through day <c>to</c>, both included,
/// does the sums in the database and gives money out (negative values) as a positive amount.
/// </summary>
public interface IReportQueries
{
    /// <summary>The money in and out of each month that has transactions.</summary>
    Task<IReadOnlyList<MonthTotals>> SumByMonthAsync(DateOnly from, DateOnly to);

    /// <summary>
    /// The money out of each category that has expenses, the largest first; the same amount follows the alphabetical order of
    /// the names, and then the oldest category.
    /// </summary>
    Task<IReadOnlyList<CategoryExpense>> SumExpensesByCategoryAsync(DateOnly from, DateOnly to);

    /// <summary>The money out of each day that has expenses.</summary>
    Task<IReadOnlyList<DayExpense>> SumExpensesByDayAsync(DateOnly from, DateOnly to);

    /// <summary>
    /// Every transaction, with the current name and color of its category, the newest date first; on the same date, the one
    /// recorded last comes first.
    /// </summary>
    Task<IReadOnlyList<ReportTransaction>> ListTransactionsAsync(DateOnly from, DateOnly to);
}
