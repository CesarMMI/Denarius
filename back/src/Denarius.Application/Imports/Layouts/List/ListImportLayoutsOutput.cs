using Denarius.Application.Shared;
using Denarius.Domain.Imports;

namespace Denarius.Application.Imports.Layouts.List;

public record ListImportLayoutsOutput(IReadOnlyList<ListImportLayoutsItemOutput> Items, int Total) : PagedOutput<ListImportLayoutsItemOutput>(Items, Total);

/// <summary>A saved layout. The reading has the shape of the input, so it can be sent back as it is; the fields come by position.</summary>
public record ListImportLayoutsItemOutput
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public string Name { get; init; }
    public Guid? DefaultCategoryId { get; init; }
    public Guid? DefaultAccountId { get; init; }
    public ImportReadingInput Reading { get; init; }

    public ListImportLayoutsItemOutput(ImportLayout layout)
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
