using Denarius.Application.Shared;
using Denarius.Application.Transactions;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;

namespace Denarius.Application.Imports.Preview;

/// <summary>
/// Reads a file with the given definition and returns its data lines, valid or not. The file stays in memory, never stored,
/// and nothing of it goes into the messages. It writes nothing.
/// </summary>
internal class PreviewImportUseCase(IDelimitedTextReader reader, TransactionDuplicateMatcher matcher) : IPreviewImportUseCase
{
    private const int ChunkSize = 81920;

    public async Task<PreviewImportOutput> Execute(PreviewImportInput input)
    {
        // The definition comes first: with an invalid one the file is not even read.
        var reading = (DelimitedTextReading)input.Reading.ToDomain();

        var content = await ReadFileAsync(input.File);

        var lineReader = new ImportLineReader(reading);
        var lines = new List<ImportLine>();
        var skipHeader = reading.HasHeader;

        // Enumerating to the end (or to the line that is one too many) is what finds the quotes never closed.
        foreach (var record in reader.Read(content, reading))
        {
            if (skipHeader)
            {
                skipHeader = false;
                // Quotes without a pair in the header took transactions with them: it goes on as an invalid line.
                if (record.UnpairedQuoteEnd is null)
                    continue;
            }

            if (lines.Count == ImportFile.MaxLines)
                throw new AppException($"O arquivo tem mais de {ImportFile.MaxLines.ToMessage()} transações.");

            lines.Add(lineReader.Read(record));
        }

        if (lines.Count is 0)
            throw new AppException("O arquivo não tem transações.");

        var duplicates = await FindDuplicatesAsync(lines, input.AccountId);

        return new PreviewImportOutput(lines.Select((line, i) => ToOutput(line, duplicates.GetValueOrDefault(i))).ToList());
    }

    /// <summary>At most <see cref="ImportFile.MaxBytes"/> + 1 bytes are read: one more is enough to know the file is too big.</summary>
    private static async Task<ReadOnlyMemory<byte>> ReadFileAsync(Stream file)
    {
        var limit = ImportFile.MaxBytes + 1;
        using var buffer = new MemoryStream();
        var chunk = new byte[ChunkSize];

        while (buffer.Length < limit)
        {
            var read = await file.ReadAsync(chunk.AsMemory(0, (int)Math.Min(ChunkSize, limit - buffer.Length)));
            if (read is 0)
                break;

            buffer.Write(chunk, 0, read);
        }

        if (buffer.Length > ImportFile.MaxBytes)
            throw new AppException($"O arquivo passa de {ImportFile.MaxMegabytes} MB.");

        return buffer.GetBuffer().AsMemory(0, (int)buffer.Length);
    }

    /// <summary>The registered transaction of each line (by position) that may duplicate it. Only valid lines that do not look like a balance are compared.</summary>
    private async Task<Dictionary<int, ImportPreviewDuplicateOutput>> FindDuplicatesAsync(List<ImportLine> lines, Guid? accountId)
    {
        if (accountId is not { } account)
            return [];

        var positions = new List<int>();
        var keys = new List<TransactionDuplicateKey>();
        for (var i = 0; i < lines.Count; i++)
        {
            if (lines[i] is { IsValid: true, LooksLikeBalance: false } line)
            {
                positions.Add(i);
                keys.Add(new TransactionDuplicateKey(account, line.Date!.Value, line.Value!.Amount));
            }
        }

        var matches = await matcher.MatchAsync(keys);

        return matches.ToDictionary(m => positions[m.Index], m => new ImportPreviewDuplicateOutput(m.TransactionId, m.Description));
    }

    private static ImportPreviewLineOutput ToOutput(ImportLine line, ImportPreviewDuplicateOutput? duplicate)
        => new(line.LineNumber, line.Date, line.Description, line.Value?.Amount, line.Error, line.LooksLikeBalance, duplicate);
}
