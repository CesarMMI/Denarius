using Denarius.Application.Shared;
using Denarius.Domain.Imports;

namespace Denarius.Application.Imports.Preview;

/// <summary>
/// Reads the bytes of a delimited text file into records. It works only in memory and never writes, logs or repeats the content:
/// the reasons the file is refused are fixed messages with, at most, a line number.
/// </summary>
public interface IDelimitedTextReader
{
    /// <summary>
    /// Decodes the file (UTF-8, or Windows-1252 when there is no BOM and it is not valid UTF-8), checks that it is legible,
    /// discards the first <see cref="ImportReading.SkippedLines"/> lines as text and returns the records on demand, in the order of the file.
    /// Blank records, those with only spaces and tabs in every column, are not returned.
    /// </summary>
    /// <exception cref="AppException">
    /// Thrown by this call when the file is not legible text, and while the records are enumerated
    /// when a quote is never closed.
    /// </exception>
    IEnumerable<ImportRecord> Read(ReadOnlyMemory<byte> content, DelimitedTextReading reading);
}
