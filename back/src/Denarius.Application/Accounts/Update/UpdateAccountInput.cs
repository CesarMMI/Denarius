namespace Denarius.Application.Accounts.Update;

/// <summary>Name and color only: the balance cannot be set, it is always the sum of the transactions.</summary>
public record UpdateAccountInput
{
    public string Name { get; init; } = string.Empty;
    public string Color { get; init; } = string.Empty;

    public UpdateAccountInput(string name, string color)
    {
        Name = name;
        Color = color;
    }
}
