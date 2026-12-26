namespace Denarius.Domain.Imports;

/// <summary>
/// One record of a tabular file, already split into columns by the reader of the format.
/// </summary>
/// <param name="LineNumber">The line of the file where the record starts, from 1.</param>
/// <param name="Cells">The cells with the quotes that wrapped them already removed, at most the column count of the layout.</param>
/// <param name="HasExtraColumn">Whether a column past the column count of the layout is filled.</param>
/// <param name="UnpairedQuoteEnd">The last line of the file the record takes, when quotes without a pair joined lines or columns into it; otherwise null.</param>
public sealed record ImportRecord(int LineNumber, IReadOnlyList<string> Cells, bool HasExtraColumn = false, int? UnpairedQuoteEnd = null)
{
    /// <summary>A record is blank when every cell, without the spaces and tabs at the ends, is empty, and no extra column is filled.</summary>
    public bool IsBlank => !HasExtraColumn && Cells.All(cell => cell.AsSpan().Trim(" \t").IsEmpty);
}
