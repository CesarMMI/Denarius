using System.Text.Json.Serialization;

namespace Denarius.Application.Imports.Layouts.Update;

/// <summary>
/// What replaces the saved layout: a name, optional defaults and the reading. A missing name or reading is refused by the use case,
/// with the reason of its rule.
/// </summary>
public record UpdateImportLayoutInput(
    string Name,
    ImportReadingInput Reading,
    Guid? DefaultCategoryId = null,
    Guid? DefaultAccountId = null)
{
    /// <summary>Comes from the route, never from the body.</summary>
    [JsonIgnore]
    public Guid Id { get; init; }
}
