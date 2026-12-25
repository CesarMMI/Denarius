namespace Denarius.Application.Transactions;

internal static class DateExtensions
{
    /// <summary>The calendar day as written, whatever the time and the offset: the date is never converted to another time zone.</summary>
    public static DateOnly ToDay(this DateTimeOffset date) => DateOnly.FromDateTime(date.DateTime);
}
