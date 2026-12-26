using System.Diagnostics.CodeAnalysis;

namespace Denarius.Domain.Shared;

/// <summary>What a transaction was: a text with no white space at its ends, never empty.</summary>
public sealed record Description
{
    public const int MaxLength = 255;

    public const string RequiredMessage = "A descrição da transação é obrigatória.";
    public static readonly string MaxLengthMessage = $"A descrição da transação não pode ter mais que {MaxLength} caracteres.";
    public const string InvalidCharacterMessage = "A descrição da transação tem um caractere inválido.";

    public string Value { get; }

    public Description(string? value)
    {
        value = Normalize(value);

        if (FindError(value) is { } error)
            throw new DomainException(error);

        Value = value;
    }

    /// <summary>For the persistence to read a saved description, without applying the rules again.</summary>
    private Description()
    {
        Value = null!;
    }

    /// <summary>Creates the description or, if the text breaks a rule, gives the reason instead of throwing.</summary>
    public static bool TryCreate(string? value, [NotNullWhen(true)] out Description? description, [NotNullWhen(false)] out string? error)
    {
        error = FindError(Normalize(value));
        description = error is null ? new Description(value) : null;

        return description is not null;
    }

    /// <summary>The text without the Unicode white space at its ends; a missing one is empty.</summary>
    private static string Normalize(string? value) => value?.Trim() ?? "";

    private static string? FindError(string value)
    {
        if (value.Length == 0)
            return RequiredMessage;

        if (value.Length > MaxLength)
            return MaxLengthMessage;

        // The null character is not text, and cannot be stored.
        return value.Contains('\0') ? InvalidCharacterMessage : null;
    }
}
