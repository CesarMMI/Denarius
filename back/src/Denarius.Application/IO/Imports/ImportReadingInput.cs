using System.Text.Json.Serialization;

namespace Denarius.Application.IO.Imports;

/// <summary>
/// How to read a file, with no name and no defaults: the same object in a layout and in the reading of a file.
/// The options of the chosen format come in the property with its name, which is required for it. The other properties
/// are required in the JSON, so that a missing one is a 400 of the MVC and not the default of its type.
/// </summary>
public record ImportReadingInput(
    [property: JsonRequired] ImportFormat Format,
    DelimitedTextOptionsInput? DelimitedText,
    [property: JsonRequired] int SkippedLines,
    [property: JsonRequired] bool HasHeader,
    [property: JsonRequired] bool InvertSign,
    [property: JsonRequired] IReadOnlyList<ImportLayoutFieldInput?>? Fields);
