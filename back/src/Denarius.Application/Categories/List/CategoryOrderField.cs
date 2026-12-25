using System.Text.Json.Serialization;

namespace Denarius.Application.Categories.List;

/// <summary>Written <c>name</c>, <c>transactionCount</c> and <c>balance</c> in JSON, as the API reads it from the query string.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<CategoryOrderField>))]
public enum CategoryOrderField
{
    [JsonStringEnumMemberName("name")]
    Name,
    [JsonStringEnumMemberName("transactionCount")]
    TransactionCount,
    [JsonStringEnumMemberName("balance")]
    Balance
}
