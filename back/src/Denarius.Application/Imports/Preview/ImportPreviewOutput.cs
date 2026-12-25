namespace Denarius.Application.Imports.Preview;

/// <summary>The data lines of the file, in its order.</summary>
public record ImportPreviewOutput(IReadOnlyList<ImportPreviewLineOutput> Lines);

/// <summary>
/// A valid line has the date and the value and no error; an invalid one has only <paramref name="Line"/> and <paramref name="Error"/>.
/// The date is the calendar day at midnight with no kind, as in <c>TransactionOutput</c>.
/// </summary>
public record ImportPreviewLineOutput(
    int Line,
    DateTime? Date,
    string? Description,
    decimal? Value,
    string? Error,
    bool LooksLikeBalance,
    ImportPreviewDuplicateOutput? DuplicateOf);

/// <summary>The registered transaction a line may duplicate.</summary>
public record ImportPreviewDuplicateOutput(Guid TransactionId, string? Description);
