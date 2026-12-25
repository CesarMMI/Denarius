using System.Text.Json.Serialization;

namespace Denarius.Application.Accounts.List;

/// <summary>Written <c>name</c>, <c>balance</c>, <c>monthBalance</c> and <c>currentBalance</c> in JSON, as the API reads it from the query string.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<AccountOrderField>))]
public enum AccountOrderField
{
    [JsonStringEnumMemberName("name")]
    Name,
    [JsonStringEnumMemberName("balance")]
    Balance,
    [JsonStringEnumMemberName("monthBalance")]
    MonthBalance,
    [JsonStringEnumMemberName("currentBalance")]
    CurrentBalance
}
