using System.Text.Json.Serialization;

namespace Denarius.Application.IO.Imports;

/// <summary>Written <c>delimitedText</c> in JSON. Each new format adds a member here and an options property in <see cref="ImportReadingInput"/>.</summary>
[JsonConverter(typeof(ImportEnumConverter<ImportFormat>))]
public enum ImportFormat
{
    [JsonStringEnumMemberName("delimitedText")]
    DelimitedText
}
