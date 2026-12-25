using System.Text.Json.Serialization;

namespace Denarius.Application.Accounts.List;

/// <summary>Which accounts the list keeps by the sign of their balance at the end of the month. Written <c>all</c>, <c>positive</c>, <c>negative</c> and <c>zero</c> in JSON, as the API reads it from the query string.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<AccountBalanceSign>))]
public enum AccountBalanceSign
{
    [JsonStringEnumMemberName("all")]
    All,
    [JsonStringEnumMemberName("positive")]
    Positive,
    [JsonStringEnumMemberName("negative")]
    Negative,
    [JsonStringEnumMemberName("zero")]
    Zero
}
