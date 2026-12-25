using Denarius.Domain.Accounts;

namespace Denarius.Application.Accounts;

public record AccountOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; private set; }
    public string Name { get; private set; }
    public string Color { get; private set; }

    /// <summary>Every transaction up to the end of the month, future ones included.</summary>
    public decimal Balance { get; private set; }

    /// <summary>Only the transactions of the month.</summary>
    public decimal MonthBalance { get; private set; }

    /// <summary>Every transaction up to today, in São Paulo.</summary>
    public decimal CurrentBalance { get; private set; }

    public bool CanDelete { get; private set; }

    public AccountOutput(Account account, decimal balance = 0, decimal monthBalance = 0, decimal currentBalance = 0, bool canDelete = true)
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
