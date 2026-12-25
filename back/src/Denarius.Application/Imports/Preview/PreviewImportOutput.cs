namespace Denarius.Application.Imports.Preview;

/// <summary>The data lines of the file, in its order.</summary>
public record PreviewImportOutput(IReadOnlyList<ImportPreviewLineOutput> Lines);

/// <summary>
/// A valid line has the date, the description and the value and no error; an invalid one has only <paramref name="Line"/> and <paramref name="Error"/>.
/// The date is a calendar day, as in a registered transaction.
/// </summary>
public record ImportPreviewLineOutput(
    int Line,
    DateOnly? Date,
    string? Description,
    decimal? Value,
    string? Error,
    bool LooksLikeBalance,
    ImportPreviewDuplicateOutput? DuplicateOf);

/// <summary>The registered transaction a line may duplicate.</summary>
public record ImportPreviewDuplicateOutput(Guid TransactionId, string Description);
