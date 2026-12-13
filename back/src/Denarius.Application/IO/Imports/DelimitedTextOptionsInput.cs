using System.Text.Json.Serialization;

namespace Denarius.Application.IO.Imports;

/// <summary>The options of the delimited text format. Both are required in the JSON, so that a missing one is a 400 of the MVC and not a default.</summary>
public record DelimitedTextOptionsInput(
    [property: JsonRequired] string Separator,
    [property: JsonRequired] int ColumnCount);
