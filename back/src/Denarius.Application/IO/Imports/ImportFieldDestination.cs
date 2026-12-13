using System.Text.Json.Serialization;

namespace Denarius.Application.IO.Imports;

/// <summary>Written <c>date</c>, <c>description</c> and <c>value</c> in JSON.</summary>
[JsonConverter(typeof(ImportEnumConverter<ImportFieldDestination>))]
public enum ImportFieldDestination
{
    [JsonStringEnumMemberName("date")]
    Date,
    [JsonStringEnumMemberName("description")]
    Description,
    [JsonStringEnumMemberName("value")]
    Value
}
