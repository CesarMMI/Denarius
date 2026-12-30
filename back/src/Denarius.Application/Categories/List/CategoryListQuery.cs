namespace Denarius.Application.Categories.List;

/// <summary>What <see cref="ICategoryQueries.ListWithUsageAsync"/> counts, sums, filters and sorts by; the filters combine with AND.</summary>
public record CategoryListQuery
{
    /// <summary>Already trimmed. Matches a part of the name, ignoring case and accents; <c>null</c> means no search.</summary>
    public string? Name { get; init; }

    /// <summary>The count and the balance take the transactions dated from this day on (inclusive); <c>null</c> means no start.</summary>
    public DateOnly? From { get; init; }

    /// <summary>The count and the balance take the transactions dated up to this day (inclusive); <c>null</c> means no end.</summary>
    public DateOnly? To { get; init; }

    /// <summary><c>true</c> keeps the categories with transactions in the range, <c>false</c> those without; <c>null</c> keeps both.</summary>
    public bool? WithTransaction { get; init; }

    public CategoryOrderField SortBy { get; init; } = CategoryOrderField.Name;

    public bool Ascending { get; init; } = true;
}
