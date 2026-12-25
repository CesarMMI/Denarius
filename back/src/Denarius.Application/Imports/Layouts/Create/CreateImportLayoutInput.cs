using System.Text.Json.Serialization;

namespace Denarius.Application.Imports.Layouts.Create;

/// <summary>A name, optional defaults and the reading. The name and the reading are required in the JSON.</summary>
public record CreateImportLayoutInput(
    [property: JsonRequired] string Name,
    Guid? DefaultCategoryId,
    Guid? DefaultAccountId,
    [property: JsonRequired] ImportReadingInput Reading);
