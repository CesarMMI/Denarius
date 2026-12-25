using System.Text.Json.Serialization;

namespace Denarius.Application.Imports.Layouts.Update;

/// <summary>What replaces the saved layout: a name, optional defaults and the reading. The name and the reading are required in the JSON.</summary>
public record UpdateImportLayoutInput(
    [property: JsonRequired] string Name,
    Guid? DefaultCategoryId,
    Guid? DefaultAccountId,
    [property: JsonRequired] ImportReadingInput Reading)
{
    /// <summary>Comes from the route, never from the body.</summary>
    [JsonIgnore]
    public Guid Id { get; init; }
}
