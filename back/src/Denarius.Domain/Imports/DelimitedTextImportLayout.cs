using Denarius.Domain.Shared;

namespace Denarius.Domain.Imports;

/// <summary>A layout for delimited text files.</summary>
public sealed class DelimitedTextImportLayout : ImportLayout
{
    public override ImportFormat Format => ImportFormat.DelimitedText;
    public string Separator { get; private set; }
    public int ColumnCount { get; private set; }

    public DelimitedTextImportLayout(Name name, Guid? defaultCategoryId, Guid? defaultAccountId, DelimitedTextReading reading)
        : base(name, defaultCategoryId, defaultAccountId, reading)
    {
        Separator = reading.Separator;
        ColumnCount = reading.ColumnCount;
    }

    /// <summary>For the persistence to read a saved layout.</summary>
    private DelimitedTextImportLayout()
    {
        Separator = null!;
    }

    protected override bool Accepts(ImportReading reading) => reading is DelimitedTextReading;

    protected override void ApplyFormatOptions(ImportReading reading)
    {
        var delimitedText = (DelimitedTextReading)reading;
        Separator = delimitedText.Separator;
        ColumnCount = delimitedText.ColumnCount;
    }

    public override DelimitedTextReading ToReading() => new(Separator, ColumnCount, SkippedLines, HasHeader, InvertSign, Fields);
}
