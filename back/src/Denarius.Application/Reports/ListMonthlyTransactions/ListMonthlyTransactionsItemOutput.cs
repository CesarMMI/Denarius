using Denarius.Application.Transactions;

namespace Denarius.Application.Reports.ListMonthlyTransactions;

/// <summary>A transaction as the reports show it: the sign of its value becomes its type, and the amount is positive.</summary>
public record ListMonthlyTransactionsItemOutput
{
    public Guid Id { get; init; }
    public DateOnly Date { get; init; }
    public string Description { get; init; }
    public string CategoryName { get; init; }
    /// <summary>The category's current color: a <c>#</c> followed by six uppercase hexadecimal digits.</summary>
    public string Color { get; init; }
    public TransactionType Type { get; init; }
    public decimal Amount { get; init; }

    public ListMonthlyTransactionsItemOutput(ReportTransaction transaction)
    {
        Id = transaction.Id;
        Date = transaction.Date;
        Description = transaction.Description;
        CategoryName = transaction.CategoryName;
        Color = transaction.Color;
        Type = transaction.Value > 0 ? TransactionType.In : TransactionType.Out;
        Amount = Math.Abs(transaction.Value);
    }
}
