namespace Denarius.Application.Imports.Preview;

/// <summary>
/// A file to read and how to read it. The account is optional: with it, each valid line comes with the registered transaction
/// it may duplicate. The file is only read in memory, never stored.
/// </summary>
public record ImportPreviewInput(Stream File, ImportReadingInput Reading, Guid? AccountId = null);
