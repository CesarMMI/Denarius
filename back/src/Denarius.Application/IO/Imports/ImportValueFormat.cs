using System.Text.Json.Serialization;

namespace Denarius.Application.IO.Imports;

/// <summary>Written <c>commaDecimal</c> (1.234,56) and <c>dotDecimal</c> (1,234.56) in JSON.</summary>
[JsonConverter(typeof(ImportEnumConverter<ImportValueFormat>))]
public enum ImportValueFormat
{
    [JsonStringEnumMemberName("commaDecimal")]
    CommaDecimal,
    [JsonStringEnumMemberName("dotDecimal")]
    DotDecimal
}
