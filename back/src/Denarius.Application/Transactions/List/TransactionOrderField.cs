using System.Text.Json.Serialization;

namespace Denarius.Application.Transactions.List;

/// <summary>Written <c>date</c>, <c>description</c>, <c>value</c>, <c>categoryName</c> and <c>accountName</c> in JSON, as the API reads it from the query string.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<TransactionOrderField>))]
public enum TransactionOrderField
{
    [JsonStringEnumMemberName("date")]
    Date,
    [JsonStringEnumMemberName("description")]
    Description,
    [JsonStringEnumMemberName("value")]
    Value,
    [JsonStringEnumMemberName("categoryName")]
    CategoryName,
    [JsonStringEnumMemberName("accountName")]
    AccountName
}
