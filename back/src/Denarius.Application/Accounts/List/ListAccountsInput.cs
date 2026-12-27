using Denarius.Application.Shared;

namespace Denarius.Application.Accounts.List;

public record ListAccountsInput : PageInput
{
    public string? Name { get; init; }

    /// <summary>Any day of the month the balances refer to; <c>null</c> means the current month.</summary>
    public DateOnly? DateRef { get; init; }

    public bool? WithTransaction { get; init; }
    public AccountBalanceSign BalanceSign { get; init; } = AccountBalanceSign.All;
    public AccountOrderField OrderBy { get; init; } = AccountOrderField.Name;
    public bool Asc { get; init; } = true;
}
