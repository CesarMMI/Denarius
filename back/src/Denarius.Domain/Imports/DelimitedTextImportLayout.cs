namespace Denarius.Domain.Imports;

/// <summary>A layout for delimited text files.</summary>
public sealed class DelimitedTextImportLayout : ImportLayout
{
    public override ImportFormat Format => ImportFormat.DelimitedText;
    public string Separator { get; private set; }
    public int ColumnCount { get; private set; }

    public DelimitedTextImportLayout(string name, Guid? defaultCategoryId, Guid? defaultAccountId, DelimitedTextReading reading)
        : base(name, defaultCategoryId, defaultAccountId, reading)
    {
        Separator = reading.Separator;
        ColumnCount = reading.ColumnCount;
    }

    private DelimitedTextImportLayout(Guid id, DateTime createdAt, DateTime updatedAt, string name, Guid? defaultCategoryId, Guid? defaultAccountId, int skippedLines, bool hasHeader, bool invertSign, string separator, int columnCount)
        : base(id, createdAt, updatedAt, name, defaultCategoryId, defaultAccountId, skippedLines, hasHeader, invertSign)
    {
        Separator = separator;
        ColumnCount = columnCount;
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
