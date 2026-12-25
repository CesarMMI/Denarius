using Denarius.Application.Shared;

namespace Denarius.Application.Reports.GetIncomeVsExpense;

/// <summary>A month of the income-vs-expense series; money out is a positive amount.</summary>
public record GetIncomeVsExpenseItemOutput
{
    public string Month { get; init; }
    public decimal Income { get; init; }
    public decimal Expense { get; init; }
    public decimal Balance { get; init; }

    public GetIncomeVsExpenseItemOutput(YearMonth month, decimal income, decimal expense, decimal balance)
    {
        Month = month.ToString();
        Income = income;
        Expense = expense;
        Balance = balance;
    }
}
