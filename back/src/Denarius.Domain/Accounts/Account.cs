using Denarius.Domain.Shared;

namespace Denarius.Domain.Accounts;

/// <summary>Where the money is. Its balance is not stored: it is always the sum of its transactions.</summary>
public class Account : Entity
{
    public Name Name { get; private set; }
    public Color Color { get; private set; }

    public Account(Name name, Color color) : base(DateTime.UtcNow)
    {
        Name = name;
        Color = color;
    }

    /// <summary>For the persistence to read a saved account.</summary>
    private Account()
    {
        Name = null!;
        Color = null!;
    }

    public void Update(Name name, Color color)
    {
        Name = name;
        Color = color;
        MarkAsUpdated();
    }
}
