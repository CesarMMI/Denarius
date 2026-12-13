using System.Text.Json.Serialization;

namespace Denarius.Application.IO.Imports;

/// <summary>Written <c>dayMonthYear</c>, <c>monthDayYear</c> and <c>yearMonthDay</c> in JSON.</summary>
[JsonConverter(typeof(ImportEnumConverter<ImportDateFormat>))]
public enum ImportDateFormat
{
    [JsonStringEnumMemberName("dayMonthYear")]
    DayMonthYear,
    [JsonStringEnumMemberName("monthDayYear")]
    MonthDayYear,
    [JsonStringEnumMemberName("yearMonthDay")]
    YearMonthDay
}
