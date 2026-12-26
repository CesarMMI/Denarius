namespace Denarius.Domain.Shared;

/// <summary>The name the user gives to something, such as an account or a category, without surrounding whitespace.</summary>
public sealed record Name
{
    public const int MaxLength = 100;

    public string Value { get; }

    public Name(string value)
    {
        if (string.IsNullOrWhiteSpace(value))
            throw new DomainException("O nome não pode ser vazio.");

        value = value.Trim();

        if (value.Length > MaxLength)
            throw new DomainException($"O nome não pode ter mais que {MaxLength} caracteres.");

        // The null character is not text, and cannot be stored.
        if (value.Contains('\0'))
            throw new DomainException("O nome tem um caractere inválido.");

        Value = value;
    }

    /// <summary>For the persistence to read a saved name, without applying the rules again.</summary>
    private Name()
    {
        Value = null!;
    }
}
