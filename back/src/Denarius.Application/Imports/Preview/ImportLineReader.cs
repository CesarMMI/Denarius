using System.Diagnostics.CodeAnalysis;
using Denarius.Domain.Shared;
using DomainImports = Denarius.Domain.Imports;

namespace Denarius.Application.Imports.Preview;

/// <summary>
/// Reads one record of a tabular file with the definition of a layout (the same for every tabular format).
/// It never builds a message from the text of the record: the reasons are fixed or come from the rules of <see cref="Money"/> and <see cref="Description"/>.
/// </summary>
public sealed class ImportLineReader
{
    public const string JoinedColumnsMessage = "Aspas sem par juntaram colunas desta linha.";
    public const string IncompleteMessage = "Linha incompleta.";
    public const string ExtraColumnsMessage = "Linha com colunas a mais.";
    public const string InvalidDateMessage = "Data inválida.";
    public const string InvalidValueMessage = "Valor inválido.";

    private const int MinYear = 1900;
    private const int MaxYear = 2999;
    // The integer digits of the largest value a transaction accepts.
    private const int MaxIntegerDigits = 13;

    private readonly DomainImports.ImportReading _reading;
    private readonly DomainImports.ImportLayoutField _dateField;
    private readonly DomainImports.ImportLayoutField _valueField;
    private readonly DomainImports.ImportLayoutField _descriptionField;

    public ImportLineReader(DomainImports.ImportReading reading)
    {
        _reading = reading ?? throw new ArgumentNullException(nameof(reading));
        _dateField = reading.Fields.Single(field => field.Destination == DomainImports.ImportFieldDestination.Date);
        _valueField = reading.Fields.Single(field => field.Destination == DomainImports.ImportFieldDestination.Value);
        _descriptionField = reading.Fields.Single(field => field.Destination == DomainImports.ImportFieldDestination.Description);
    }

    public ImportLine Read(ImportRecord record)
    {
        ArgumentNullException.ThrowIfNull(record);

        var line = record.LineNumber;

        // First of all: the other reasons would only be consequences of what the quotes joined.
        if (record.UnpairedQuoteEnd is { } end)
            return ImportLine.Invalid(line, end > line ? $"Aspas sem par juntaram as linhas {line} a {end}." : JoinedColumnsMessage);

        if (record.Cells.Count < _dateField.Position || record.Cells.Count < _descriptionField.Position || record.Cells.Count < _valueField.Position)
            return ImportLine.Invalid(line, IncompleteMessage);

        if (record.HasExtraColumn)
            return ImportLine.Invalid(line, ExtraColumnsMessage);

        if (!TryReadDate(record.Cells[_dateField.Position - 1], _dateField.DateFormat!.Value, out var date))
            return ImportLine.Invalid(line, InvalidDateMessage);

        if (!TryReadValue(record.Cells[_valueField.Position - 1], _valueField.ValueFormat!.Value, out var amount, out var amountError))
            return ImportLine.Invalid(line, amountError);

        if (!Money.TryCreate(_reading.InvertSign ? -amount : amount, out var value, out var ruleError))
            return ImportLine.Invalid(line, ruleError);

        var text = record.Cells[_descriptionField.Position - 1].Replace('\r', ' ').Replace('\n', ' ').Replace('\t', ' ');

        if (!Description.TryCreate(text, out var description, out var descriptionError))
            return ImportLine.Invalid(line, descriptionError);

        return ImportLine.Valid(line, date, description.Value, value, LooksLikeBalance(description.Value));
    }

    private static bool LooksLikeBalance(string description)
        => description.StartsWith("SALDO", StringComparison.OrdinalIgnoreCase)
            || description.StartsWith("S A L D O", StringComparison.OrdinalIgnoreCase);

    // Dates

    private static bool TryReadDate(string text, DomainImports.ImportDateFormat format, out DateOnly date)
    {
        date = default;

        var span = text.AsSpan().Trim();
        var end = span.IndexOfAny(' ', 'T');
        if (end >= 0)
            span = span[..end];

        if (span.IsEmpty)
            return false;

        var separator = '\0';
        foreach (var c in span)
        {
            if (c is '/' or '-' or '.')
            {
                separator = c;
                break;
            }
        }

        if (separator == '\0')
            return false;

        Span<Range> parts = stackalloc Range[4];
        if (span.Split(parts, separator) != 3)
            return false;

        var first = span[parts[0]];
        var second = span[parts[1]];
        var third = span[parts[2]];

        ReadOnlySpan<char> yearText, monthText, dayText;

        switch (format)
        {
            case DomainImports.ImportDateFormat.DayMonthYear:
                dayText = first;
                monthText = second;
                yearText = third;
                break;
            case DomainImports.ImportDateFormat.MonthDayYear:
                monthText = first;
                dayText = second;
                yearText = third;
                break;
            default:
                yearText = first;
                monthText = second;
                dayText = third;
                break;
        }

        if (!TryReadNumber(dayText, 1, 2, out var day)
            || !TryReadNumber(monthText, 1, 2, out var month)
            || !TryReadYear(yearText, out var year))
            return false;

        if (year < MinYear || year > MaxYear || month < 1 || month > 12 || day < 1 || day > DateTime.DaysInMonth(year, month))
            return false;

        date = new DateOnly(year, month, day);
        return true;
    }

    private static bool TryReadYear(ReadOnlySpan<char> text, out int year)
    {
        if (text.Length != 2 && text.Length != 4)
        {
            year = 0;
            return false;
        }

        if (!TryReadNumber(text, text.Length, text.Length, out year))
            return false;

        if (text.Length == 2)
            year += 2000;

        return true;
    }

    private static bool TryReadNumber(ReadOnlySpan<char> text, int minLength, int maxLength, out int number)
    {
        number = 0;

        if (text.Length < minLength || text.Length > maxLength)
            return false;

        foreach (var c in text)
        {
            if (!IsDigit(c))
                return false;

            number = number * 10 + (c - '0');
        }

        return true;
    }

    private static bool IsDigit(char c) => c is >= '0' and <= '9';

    // Values

    /// <summary>
    /// Reads the value from the text, with no rounding and no overflow. The <paramref name="error"/> is <see cref="InvalidValueMessage"/>
    /// or, for a text that has the shape of a number but breaks a rule of <see cref="Money"/>, the message of the rule.
    /// </summary>
    private static bool TryReadValue(string text, DomainImports.ImportValueFormat format, out decimal value, [NotNullWhen(false)] out string? error)
    {
        value = 0;
        error = InvalidValueMessage;

        var span = text.AsSpan().Trim();
        var negative = false;
        var hasSign = false;
        var parentheses = false;

        if (span.Length >= 2 && span[0] == '(' && span[^1] == ')')
        {
            parentheses = true;
            negative = true;
            span = span[1..^1].Trim();
        }

        TryReadSign(ref span, ref negative, ref hasSign);

        if (span.StartsWith("R$", StringComparison.Ordinal))
        {
            span = span[2..].TrimStart();

            if (!hasSign)
                TryReadSign(ref span, ref negative, ref hasSign);
        }

        if (hasSign && parentheses)
            return false;

        var (thousands, decimalSeparator) = format == DomainImports.ImportValueFormat.CommaDecimal ? ('.', ',') : (',', '.');

        var decimalIndex = span.IndexOf(decimalSeparator);
        ReadOnlySpan<char> integerPart = span;
        ReadOnlySpan<char> fraction = default;

        if (decimalIndex >= 0)
        {
            integerPart = span[..decimalIndex];
            fraction = span[(decimalIndex + 1)..];

            if (fraction.IsEmpty || !AllDigits(fraction))
                return false;
        }

        if (!TryReadIntegerDigits(integerPart, thousands, out var integerDigits))
            return false;

        var significantFraction = fraction.TrimEnd('0');

        // The rules of Money, in its order, on the text: no number is built when it would not fit.
        if (integerDigits.IsEmpty && significantFraction.IsEmpty)
        {
            error = Money.ZeroMessage;
            return false;
        }

        if (significantFraction.Length > 2)
        {
            error = Money.DecimalPlacesMessage;
            return false;
        }

        if (integerDigits.Length > MaxIntegerDigits)
        {
            error = Money.MaxAbsoluteMessage;
            return false;
        }

        long units = 0;
        foreach (var c in integerDigits)
            units = units * 10 + (c - '0');

        long cents = 0;
        for (var i = 0; i < 2; i++)
            cents = cents * 10 + (i < significantFraction.Length ? significantFraction[i] - '0' : 0);

        value = (units * 100 + cents) / 100m;

        if (negative)
            value = -value;

        error = null;
        return true;
    }

    private static void TryReadSign(ref ReadOnlySpan<char> span, ref bool negative, ref bool hasSign)
    {
        if (span.IsEmpty || span[0] is not ('+' or '-' or '−'))
            return;

        negative = span[0] != '+';
        hasSign = true;
        span = span[1..].TrimStart();
    }

    private static bool AllDigits(ReadOnlySpan<char> text)
    {
        foreach (var c in text)
        {
            if (!IsDigit(c))
                return false;
        }

        return true;
    }

    /// <summary>
    /// The digits of the integer part, with no thousands separators and no leading zeros. The separator is optional, and
    /// with it the groups must have three digits (the first one, one to three).
    /// </summary>
    private static bool TryReadIntegerDigits(ReadOnlySpan<char> text, char thousands, out ReadOnlySpan<char> digits)
    {
        digits = default;

        if (text.IsEmpty)
            return false;

        if (text.IndexOf(thousands) < 0)
        {
            if (!AllDigits(text))
                return false;

            digits = text.TrimStart('0');
            return true;
        }

        var buffer = new char[text.Length];
        var length = 0;
        var groupLength = 0;
        var firstGroup = true;

        foreach (var c in text)
        {
            if (c == thousands)
            {
                if (groupLength == 0 || (firstGroup && groupLength > 3) || (!firstGroup && groupLength != 3))
                    return false;

                firstGroup = false;
                groupLength = 0;
            }
            else if (IsDigit(c))
            {
                buffer[length++] = c;
                groupLength++;
            }
            else
            {
                return false;
            }
        }

        if ((firstGroup && groupLength > 3) || (!firstGroup && groupLength != 3))
            return false;

        digits = new ReadOnlySpan<char>(buffer, 0, length).TrimStart('0');
        return true;
    }
}
