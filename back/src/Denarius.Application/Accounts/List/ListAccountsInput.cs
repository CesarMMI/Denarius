using Denarius.Application.Shared;

namespace Denarius.Application.Accounts.List;

public record ListAccountsInput
{
    public string? Name { get; init; }

    /// <summary>Any date in the month the balances refer to; <c>null</c> means the current month.</summary>
    public DateTime? DateRef { get; init; }

    public bool? WithTransaction { get; init; }
    public AccountBalanceSign BalanceSign { get; init; }
    public AccountOrderField OrderBy { get; init; }
    public bool Ascending { get; init; }
    public PageInput Page { get; init; }

    public ListAccountsInput(string? name = null, DateTime? dateRef = null, bool? withTransaction = null, AccountBalanceSign balanceSign = AccountBalanceSign.All, AccountOrderField orderBy = AccountOrderField.Name, bool ascending = true, PageInput? page = null)
    {
        Name = name;
        DateRef = dateRef;
        WithTransaction = withTransaction;
        BalanceSign = balanceSign;
        OrderBy = orderBy;
        Ascending = ascending;
        Page = page ?? new PageInput();
    }
}
