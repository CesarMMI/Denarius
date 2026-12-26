using System.Text.Json.Serialization;

namespace Denarius.Application.Reports.ListMonthlyTransactions;

/// <summary>Written <c>in</c> and <c>out</c> in JSON: a transaction is always one of the two.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<MonthlyTransactionType>))]
public enum MonthlyTransactionType
{
    [JsonStringEnumMemberName("in")]
    In,
    [JsonStringEnumMemberName("out")]
    Out
}
