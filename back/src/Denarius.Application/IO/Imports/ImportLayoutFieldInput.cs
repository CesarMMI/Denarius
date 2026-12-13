using System.Text.Json.Serialization;

namespace Denarius.Application.IO.Imports;

/// <summary>
/// What one column of the file fills in. The rules (position, formats by destination) are the domain's. The position and the
/// destination are required in the JSON: a missing destination would otherwise be the first member of the enum.
/// </summary>
public record ImportLayoutFieldInput(
    [property: JsonRequired] int Position,
    [property: JsonRequired] ImportFieldDestination Destination,
    ImportDateFormat? DateFormat = null,
    ImportValueFormat? ValueFormat = null);
