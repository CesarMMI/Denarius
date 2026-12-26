namespace Denarius.Application.Reports;

/// <summary>The money out of a category, as a positive amount, with the category's current name and color.</summary>
public record CategoryExpense(Guid CategoryId, string CategoryName, string Color, decimal Expense);
