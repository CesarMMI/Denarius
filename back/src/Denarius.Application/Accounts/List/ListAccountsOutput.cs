using Denarius.Application.Shared;
using Denarius.Domain.Accounts;

namespace Denarius.Application.Accounts.List;

public record ListAccountsOutput(IReadOnlyList<ListAccountsItemOutput> Items, int Total) : PagedOutput<ListAccountsItemOutput>(Items, Total);

public record ListAccountsItemOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Name { get; init; }
    public string Color { get; init; }

    /// <summary>Every transaction up to the end of the month, future ones included.</summary>
    public decimal Balance { get; init; }

    /// <summary>Only the transactions of the month.</summary>
    public decimal MonthBalance { get; init; }

    /// <summary>Every transaction up to today, in São Paulo.</summary>
    public decimal CurrentBalance { get; init; }

    public bool CanDelete { get; init; }

    public ListAccountsItemOutput(Account account, decimal balance, decimal monthBalance, decimal currentBalance, bool canDelete)
    {
        Id = account.Id;
        CreatedAt = account.CreatedAt;
        UpdatedAt = account.UpdatedAt;
        Name = account.Name.Value;
        Color = account.Color.HexCode;
        Balance = balance;
        MonthBalance = monthBalance;
        CurrentBalance = currentBalance;
        CanDelete = canDelete;
    }
}
