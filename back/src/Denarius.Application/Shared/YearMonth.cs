using System.Globalization;

namespace Denarius.Application.Shared;

/// <summary>
/// A calendar month, written <c>yyyy-MM</c> (<c>2026-09</c>). MVC binds it from the query string through
/// <see cref="TryParse"/>, so a malformed month is rejected before any use case runs.
/// </summary>
public readonly record struct YearMonth : IComparable<YearMonth>
{
    private const string Format = "yyyy-MM";

    public DateOnly FirstDay { get; }
    public int Year => FirstDay.Year;
    public int Month => FirstDay.Month;
    public int DayCount => DateTime.DaysInMonth(Year, Month);
    public DateOnly LastDay => new(Year, Month, DayCount);

    public YearMonth(int year, int month)
    {
        FirstDay = new DateOnly(year, month, 1);
    }

    /// <summary>Refuses a month before January of the year 1 or after December of 9999: neither exists.</summary>
    public YearMonth AddMonths(int months)
    {
        // The months counted from 0001-01, which is zero.
        var index = (Year - 1) * 12 + Month - 1 + months;
        if (index is < 0 or >= 9999 * 12)
            throw new AppException("O período pedido inclui meses fora do calendário, que vai de 0001-01 a 9999-12.");

        return new YearMonth(index / 12 + 1, index % 12 + 1);
    }

    public static YearMonth FromDate(DateOnly date) => new(date.Year, date.Month);

    public static bool TryParse(string? value, IFormatProvider? provider, out YearMonth result)
    {
        var parsed = DateOnly.TryParseExact(value, Format, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date);
        result = parsed ? FromDate(date) : default;
        return parsed;
    }

    public int CompareTo(YearMonth other) => FirstDay.CompareTo(other.FirstDay);

    public static bool operator <(YearMonth left, YearMonth right) => left.CompareTo(right) < 0;

    public static bool operator >(YearMonth left, YearMonth right) => left.CompareTo(right) > 0;

    public override string ToString() => FirstDay.ToString(Format, CultureInfo.InvariantCulture);
}
