using Denarius.Application.Shared;

namespace Denarius.Application.Reports.GetIncomeVsExpense;

internal class GetIncomeVsExpenseUseCase(IReportQueries reportQueries, TimeProvider timeProvider) : IGetIncomeVsExpenseUseCase
{
    public async Task<IEnumerable<GetIncomeVsExpenseItemOutput>> Execute(GetIncomeVsExpenseInput input)
    {
        var lastMonth = input.Month ?? YearMonth.FromDate(timeProvider.GetTodayInSaoPaulo());
        var firstMonth = lastMonth.AddMonths(1 - input.Months);

        var totals = (await reportQueries.SumByMonthAsync(firstMonth.FirstDay, lastMonth.LastDay))
            .ToDictionary(t => t.Month, t => (t.Income, t.Expense));

        // A month without transactions has nothing to sum, so the series fills it in with zeros.
        return Enumerable.Range(0, input.Months)
            .Select(firstMonth.AddMonths)
            .Select(month =>
            {
                var (income, expense) = totals.GetValueOrDefault(month);
                return new GetIncomeVsExpenseItemOutput(month, income, expense, income - expense);
            })
            .ToList();
    }
}
