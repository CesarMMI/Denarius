using System.Text.Json.Serialization;

namespace Denarius.Application.Imports.Layouts;

/// <summary>The data to create a layout or to replace the one saved: a name, optional defaults and the reading. The name and the reading are required in the JSON.</summary>
public record ImportLayoutInput(
    [property: JsonRequired] string Name,
    Guid? DefaultCategoryId,
    Guid? DefaultAccountId,
    [property: JsonRequired] ImportReadingInput Reading);
