using Denarius.Domain.Exceptions;
using Denarius.Domain.ValueObjects;

namespace Denarius.Domain.Entities;

/// <summary>Where the money is. Its balance is not stored: it is always the sum of its transactions.</summary>
public class Account : Entity
{
    public const int NameMaxLength = 100;

    public string Name { get; private set; }
    public Color Color { get; private set; }

    public Account(string name, Color color) : base(Guid.NewGuid(), DateTime.UtcNow, DateTime.UtcNow)
    {
        Name = ValidateName(name);
        Color = color;
    }

    private Account(Guid id, DateTime createdAt, DateTime updatedAt, string name, Color color) : base(id, createdAt, updatedAt)
    {
        Name = name;
        Color = color;
    }

    public void Update(string name, Color color)
    {
        Name = ValidateName(name);
        Color = color;
        MarkAsUpdated();
    }

    private static string ValidateName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new DomainException("O nome da conta não pode ser vazio.");

        name = name.Trim();

        if (name.Length > NameMaxLength)
            throw new DomainException($"O nome da conta não pode ter mais que {NameMaxLength} caracteres.");

        return name;
    }
}
