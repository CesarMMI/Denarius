using Denarius.Domain.Accounts;

namespace Denarius.Application.Accounts.Create;

/// <summary>The account created, with only what is its own: what comes from the transactions is in the list.</summary>
public record CreateAccountOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Name { get; init; }
    public string Color { get; init; }

    public CreateAccountOutput(Account account)
    {
        Id = account.Id;
        CreatedAt = account.CreatedAt;
        UpdatedAt = account.UpdatedAt;
        Name = account.Name.Value;
        Color = account.Color.HexCode;
    }
}
