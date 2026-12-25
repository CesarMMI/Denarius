using Denarius.Domain.Accounts;

namespace Denarius.Application.Accounts.Update;

/// <summary>The account updated, with only what is its own: what comes from the transactions is in the list.</summary>
public record UpdateAccountOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Name { get; init; }
    public string Color { get; init; }

    public UpdateAccountOutput(Account account)
    {
        Id = account.Id;
        CreatedAt = account.CreatedAt;
        UpdatedAt = account.UpdatedAt;
        Name = account.Name.Value;
        Color = account.Color.HexCode;
    }
}
