namespace Denarius.Application.Reports;

/// <summary>The money out of a day, as a positive amount.</summary>
public record DayExpense(DateOnly Date, decimal Expense);
