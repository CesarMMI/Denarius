namespace Denarius.Application.Reports;

/// <summary>What the reports read of a transaction: its value keeps the sign, and the name and the color are its category's.</summary>
public record ReportTransaction(Guid Id, DateOnly Date, string Description, decimal Value, string CategoryName, string Color);
