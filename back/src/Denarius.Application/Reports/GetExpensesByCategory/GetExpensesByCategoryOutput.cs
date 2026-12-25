namespace Denarius.Application.Reports.GetExpensesByCategory;

public record GetExpensesByCategoryOutput
{
    /// <summary>The month's money out, as a positive amount.</summary>
    public decimal Total { get; init; }
    /// <summary>Largest amount first; past eight categories, the seven largest and then "Outras".</summary>
    public IEnumerable<CategoryExpenseOutput> Items { get; init; }

    public GetExpensesByCategoryOutput(decimal total, IEnumerable<CategoryExpenseOutput> items)
    {
        Total = total;
        Items = items;
    }
}
