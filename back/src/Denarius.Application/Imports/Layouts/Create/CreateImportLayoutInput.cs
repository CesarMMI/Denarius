using System.Text.Json.Serialization;

namespace Denarius.Application.Imports.Layouts.Create;

/// <summary>A name, optional defaults and the reading. A missing name or reading is refused by the use case, with the reason of its rule.</summary>
public record CreateImportLayoutInput(
    string Name,
    ImportReadingInput Reading,
    Guid? DefaultCategoryId = null,
    Guid? DefaultAccountId = null);
