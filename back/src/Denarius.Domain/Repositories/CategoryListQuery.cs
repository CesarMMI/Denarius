namespace Denarius.Domain.Repositories;

/// <summary>What <see cref="ICategoryRepository.ListWithUsageAsync"/> counts, sums, filters and sorts by; the filters combine with AND.</summary>
public record CategoryListQuery
{
    /// <summary>Already trimmed. Matches a part of the name, ignoring case and accents; <c>null</c> means no search.</summary>
    public string? Name { get; init; }

    /// <summary>The count and the balance take the transactions dated from here on (inclusive). UTC; <c>null</c> means no start.</summary>
    public DateTime? From { get; init; }

    /// <summary>The count and the balance take the transactions dated before this instant (exclusive). UTC; <c>null</c> means no end.</summary>
    public DateTime? To { get; init; }

    /// <summary><c>true</c> keeps the categories with transactions in the range, <c>false</c> those without; <c>null</c> keeps both.</summary>
    public bool? WithTransaction { get; init; }

    public CategorySortField SortBy { get; init; } = CategorySortField.Name;

    public bool Ascending { get; init; } = true;
}
