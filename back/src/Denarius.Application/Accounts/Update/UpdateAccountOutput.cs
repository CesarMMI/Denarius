using Denarius.Domain.Accounts;

namespace Denarius.Application.Accounts.Update;

/// <summary>The account updated. Only the list reads the transactions: here the balances are always zero, and <see cref="CanDelete"/> is always true.</summary>
public record UpdateAccountOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Name { get; init; }
    public string Color { get; init; }
    public decimal Balance { get; init; }
    public decimal MonthBalance { get; init; }
    public decimal CurrentBalance { get; init; }
    public bool CanDelete { get; init; } = true;

    public UpdateAccountOutput(Account account)
    {
        Id = account.Id;
        CreatedAt = account.CreatedAt;
        UpdatedAt = account.UpdatedAt;
        Name = account.Name.Value;
        Color = account.Color.HexCode;
    }
}
