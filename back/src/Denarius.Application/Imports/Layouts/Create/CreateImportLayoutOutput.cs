using Denarius.Domain.Imports;

namespace Denarius.Application.Imports.Layouts.Create;

/// <summary>The layout created. The reading has the shape of the input, so it can be sent back as it is; the fields come by position.</summary>
public record CreateImportLayoutOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Name { get; init; }
    public Guid? DefaultCategoryId { get; init; }
    public Guid? DefaultAccountId { get; init; }
    public ImportReadingInput Reading { get; init; }

    public CreateImportLayoutOutput(ImportLayout layout)
    {
        Id = layout.Id;
        CreatedAt = layout.CreatedAt;
        UpdatedAt = layout.UpdatedAt;
        Name = layout.Name.Value;
        DefaultCategoryId = layout.DefaultCategoryId;
        DefaultAccountId = layout.DefaultAccountId;
        Reading = layout.ToReading().ToInput();
    }
}
