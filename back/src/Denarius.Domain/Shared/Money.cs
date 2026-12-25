using System.Diagnostics.CodeAnalysis;

namespace Denarius.Domain.Shared;

/// <summary>
/// The value of a transaction: money that came in (positive) or went out (negative). It is never zero, so a balance or a
/// total, which can be, is a plain decimal.
/// </summary>
public sealed record Money
{
    public const decimal MaxAbsolute = 9_999_999_999_999.99m;

    public const string ZeroMessage = "O valor da transação não pode ser zero.";
    public const string DecimalPlacesMessage = "O valor da transação não pode ter mais que duas casas decimais.";
    public static readonly string MaxAbsoluteMessage = $"O valor da transação não pode passar de {MaxAbsolute.ToMessage()}, para mais ou para menos.";

    public decimal Amount { get; }

    public Money(decimal amount)
    {
        if (FindError(amount) is { } error)
            throw new DomainException(error);

        Amount = amount;
    }

    /// <summary>For the persistence to read a saved amount, without applying the rules again.</summary>
    private Money()
    {
    }

    /// <summary>Creates the money or, if the amount breaks a rule, gives the reason instead of throwing.</summary>
    public static bool TryCreate(decimal amount, [NotNullWhen(true)] out Money? money, [NotNullWhen(false)] out string? error)
    {
        error = FindError(amount);
        money = error is null ? new Money(amount) : null;

        return money is not null;
    }

    private static string? FindError(decimal amount)
    {
        if (amount == 0)
            return ZeroMessage;

        // The column keeps two decimal places: more would be rounded without notice, and a sub-cent amount would turn into zero.
        if (amount != Math.Round(amount, 2))
            return DecimalPlacesMessage;

        return Math.Abs(amount) > MaxAbsolute ? MaxAbsoluteMessage : null;
    }
}
