using System.Globalization;
using System.Text;
using Denarius.Domain.Exceptions;

namespace Denarius.Domain.Imports;

/// <summary>The reading of a delimited text file (CSV, TSV and the like).</summary>
public sealed class DelimitedTextReading : ImportReading
{
    public const int MaxColumnCount = 100;

    public override ImportFormat Format => ImportFormat.DelimitedText;

    /// <summary>One Unicode code point, so it can be two UTF-16 units.</summary>
    public string Separator { get; }
    public int ColumnCount { get; }

    public DelimitedTextReading(string separator, int columnCount, int skippedLines, bool hasHeader, bool invertSign, IEnumerable<ImportLayoutField?> fields)
        : base(skippedLines, hasHeader, invertSign, fields)
    {
        ValidateSeparator(separator);

        if (columnCount < 1 || columnCount > MaxColumnCount)
            throw new DomainException($"O número de colunas deve ser de 1 a {MaxColumnCount}.");

        if (Fields.Any(field => field.Position > columnCount))
            throw new DomainException("O número de colunas não pode ser menor que a posição de um campo.");

        Separator = separator;
        ColumnCount = columnCount;
    }

    /// <summary>One code point that is not a letter, a digit, a space, a quote or a control character (the tab is the exception).</summary>
    private static void ValidateSeparator(string? separator)
    {
        if (string.IsNullOrEmpty(separator) || !Rune.TryGetRuneAt(separator, 0, out var rune) || rune.Utf16SequenceLength != separator.Length)
            throw InvalidSeparator();

        var isSpace = rune.Value != '\t' && (Rune.IsWhiteSpace(rune) || Rune.GetUnicodeCategory(rune) is UnicodeCategory.SpaceSeparator or UnicodeCategory.LineSeparator or UnicodeCategory.ParagraphSeparator);
        var isControl = Rune.IsControl(rune) && rune.Value != '\t';

        if (Rune.IsLetter(rune) || Rune.IsDigit(rune) || isSpace || isControl || rune.Value == '"')
            throw InvalidSeparator();
    }

    private static DomainException InvalidSeparator()
        => new("O separador deve ser um só caractere, diferente de letra, algarismo, espaço, aspas e caracteres de controle (a tabulação é aceita).");
}
