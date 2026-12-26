using Denarius.Domain.Shared;

namespace Denarius.Application.Imports.Preview;

/// <summary>
/// A record read with the definition of a layout: valid, with the date, description and value, or invalid, with only the reason.
/// </summary>
public sealed record ImportLine
{
    /// <summary>The line of the file where the record starts.</summary>
    public int LineNumber { get; }
    /// <summary>The calendar day, with no time or time zone.</summary>
    public DateOnly? Date { get; }
    public string? Description { get; }
    public Money? Value { get; }
    public string? Error { get; }
    /// <summary>Only a warning on a valid line: the description looks like a balance line.</summary>
    public bool LooksLikeBalance { get; }
    public bool IsValid => Error is null;

    private ImportLine(int lineNumber, DateOnly? date, string? description, Money? value, string? error, bool looksLikeBalance)
    {
        LineNumber = lineNumber;
        Date = date;
        Description = description;
        Value = value;
        Error = error;
        LooksLikeBalance = looksLikeBalance;
    }

    public static ImportLine Valid(int lineNumber, DateOnly date, string description, Money value, bool looksLikeBalance)
        => new(lineNumber, date, description, value, null, looksLikeBalance);

    public static ImportLine Invalid(int lineNumber, string error)
        => new(lineNumber, null, null, null, error, false);
}
