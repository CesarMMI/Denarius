using System.Globalization;

namespace Denarius.Application.Tests.Transactions;

/// <summary>The ways a consumer may write the date of a transaction, and the day each one means.</summary>
public static class TransactionDates
{
    public static TheoryData<string, string> Accepted => new()
    {
        { "2026-11-30", "2026-11-30" },
        { "2026-11-30T10:00:00", "2026-11-30" },
        { "2026-11-30T23:59:59Z", "2026-11-30" },
        { "2026-11-30T23:00:00-03:00", "2026-11-30" },
        { "2026-11-30T00:00:00+03:00", "2026-11-30" },
        { "0001-01-02", "0001-01-02" },
        { "9999-12-31", "9999-12-31" }
    };

    /// <summary>The first day of the calendar counts as no date, whatever the time.</summary>
    public static TheoryData<string> Missing => new()
    {
        "0001-01-01",
        "0001-01-01T10:00:00",
        "0001-01-01T23:59:59Z",
        "0001-01-01T23:00:00-03:00"
    };

    public static DateTimeOffset Written(string date) => DateTimeOffset.Parse(date, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal);

    public static DateOnly Day(string day) => DateOnly.ParseExact(day, "yyyy-MM-dd", CultureInfo.InvariantCulture);
}
