namespace Denarius.Application.Accounts.List;

/// <summary>What <see cref="IAccountQueries.ListWithBalancesAsync"/> sums, filters and sorts by; the filters combine with AND.</summary>
public record AccountListQuery
{
    /// <summary>First day of the month the balances refer to.</summary>
    public required DateOnly MonthStart { get; init; }

    /// <summary>Last day of that month: the balance and the month's balance take the transactions dated up to it (inclusive).</summary>
    public required DateOnly MonthEnd { get; init; }

    /// <summary>The current balance takes the transactions dated up to this day (inclusive).</summary>
    public required DateOnly Today { get; init; }

    /// <summary>Already trimmed. Matches a part of the name, ignoring case and accents; <c>null</c> means no search.</summary>
    public string? Name { get; init; }

    /// <summary><c>true</c> keeps the accounts with transactions, <c>false</c> those without; <c>null</c> keeps both.</summary>
    public bool? WithTransaction { get; init; }

    /// <summary>Filters by the sign of the balance at the end of the month.</summary>
    public AccountBalanceSign BalanceSign { get; init; } = AccountBalanceSign.All;

    public AccountOrderField SortBy { get; init; } = AccountOrderField.Name;

    public bool Ascending { get; init; } = true;
}
