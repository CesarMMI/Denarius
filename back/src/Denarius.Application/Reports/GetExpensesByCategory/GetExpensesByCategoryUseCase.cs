using Denarius.Application.Shared;

namespace Denarius.Application.Reports.GetExpensesByCategory;

internal class GetExpensesByCategoryUseCase(IReportQueries reportQueries, TimeProvider timeProvider) : IGetExpensesByCategoryUseCase
{
    /// <summary>Past eight categories, the smallest are added up into "Outras", so the list never has more than eight items.</summary>
    private const int MaxItems = 8;

    public async Task<GetExpensesByCategoryOutput> Execute(GetExpensesByCategoryInput input)
    {
        var month = input.Month ?? YearMonth.FromDate(timeProvider.GetTodayInSaoPaulo());

        // Already with the largest first.
        var expenses = await reportQueries.SumExpensesByCategoryAsync(month.FirstDay, month.LastDay);
        var total = expenses.Sum(e => e.Expense);

        var shown = expenses.Count > MaxItems ? expenses.Take(MaxItems - 1).ToList() : expenses;
        var items = shown
            .Select(e => new CategoryExpenseOutput(e.CategoryId, e.CategoryName, e.Color, e.Expense, Percentage(e.Expense, total)))
            .ToList();

        // The tail stays last, even when it adds up to more than some of the categories shown.
        if (shown.Count < expenses.Count)
        {
            var others = expenses.Skip(shown.Count).Sum(e => e.Expense);
            items.Add(new CategoryExpenseOutput(null, "Outras", null, others, Percentage(others, total)));
        }

        return new GetExpensesByCategoryOutput(total, items);
    }

    private static decimal Percentage(decimal part, decimal whole) => Math.Round(part * 100 / whole, 2, MidpointRounding.AwayFromZero);
}
