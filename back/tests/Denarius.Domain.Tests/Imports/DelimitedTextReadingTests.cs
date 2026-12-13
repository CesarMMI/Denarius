using Denarius.Domain.Exceptions;
using Denarius.Domain.Imports;

namespace Denarius.Domain.Tests.Imports;

public class DelimitedTextReadingTests
{
    private const string SeparatorMessage = "O separador deve ser um só caractere, diferente de letra, algarismo, espaço, aspas e caracteres de controle (a tabulação é aceita).";

    internal static ImportLayoutField DateField(int position = 1) => new(position, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear);
    internal static ImportLayoutField DescriptionField(int position = 2) => new(position, ImportFieldDestination.Description);
    internal static ImportLayoutField ValueField(int position = 3) => new(position, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal);
    internal static ImportLayoutField[] ValidFields() => [DateField(), DescriptionField(), ValueField()];

    private static DelimitedTextReading Reading(string separator = ";", int columnCount = 3, int skippedLines = 0, bool hasHeader = false, bool invertSign = false, IEnumerable<ImportLayoutField?>? fields = null)
        => new(separator, columnCount, skippedLines, hasHeader, invertSign, fields ?? ValidFields());

    [Fact]
    public void Constructor_ValidReading_CreatesReading()
    {
        var fields = ValidFields();

        var reading = new DelimitedTextReading(";", 3, 2, true, true, fields);

        Assert.Equal(ImportFormat.DelimitedText, reading.Format);
        Assert.Equal(";", reading.Separator);
        Assert.Equal(3, reading.ColumnCount);
        Assert.Equal(2, reading.SkippedLines);
        Assert.True(reading.HasHeader);
        Assert.True(reading.InvertSign);
        Assert.Equal(fields, reading.Fields);
    }

    [Fact]
    public void Constructor_FieldsList_IsCopied()
    {
        var fields = new List<ImportLayoutField>(ValidFields());

        var reading = Reading(fields: fields);
        fields.Clear();

        Assert.Equal(3, reading.Fields.Count);
    }

    [Theory]
    [InlineData("\t")]
    [InlineData(";")]
    [InlineData(",")]
    [InlineData("|")]
    [InlineData("/")]
    [InlineData("-")]
    [InlineData(".")]
    [InlineData("😀")]
    public void Constructor_AcceptedSeparator_CreatesReading(string separator)
    {
        Assert.Equal(separator, Reading(separator).Separator);
    }

    [Theory]
    [InlineData("a")]
    [InlineData("é")]
    [InlineData("5")]
    [InlineData("٣")]
    [InlineData(" ")]
    [InlineData(" ")]
    [InlineData(" ")]
    [InlineData("\"")]
    [InlineData("\n")]
    [InlineData("\r")]
    [InlineData("\u0000")]
    [InlineData("\u007F")]
    [InlineData("")]
    [InlineData(null)]
    [InlineData(";;")]
    [InlineData("ab")]
    [InlineData("😀😀")]
    [InlineData("\ud83d")]
    public void Constructor_RejectedSeparator_ThrowsDomainException(string? separator)
    {
        var exception = Assert.Throws<DomainException>(() => Reading(separator!));

        Assert.Equal(SeparatorMessage, exception.Message);
    }

    [Theory]
    [InlineData(2, 2)]
    [InlineData(5, 2)]
    [InlineData(100, 100)]
    [InlineData(100, 2)]
    public void Constructor_ColumnCountAtLeastTheLastPosition_CreatesReading(int columnCount, int lastPosition)
    {
        var reading = Reading(columnCount: columnCount, fields: [DateField(1), ValueField(lastPosition)]);

        Assert.Equal(columnCount, reading.ColumnCount);
    }

    [Fact]
    public void Constructor_SingleColumnWithAFieldInTheSecond_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => Reading(columnCount: 1, fields: [DateField(1), ValueField(2)]));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(101)]
    public void Constructor_ColumnCountOutOfRange_ThrowsDomainException(int columnCount)
    {
        var exception = Assert.Throws<DomainException>(() => Reading(columnCount: columnCount));

        Assert.Equal("O número de colunas deve ser de 1 a 100.", exception.Message);
    }

    [Fact]
    public void Constructor_ColumnCountBelowTheLastPosition_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => Reading(columnCount: 2));

        Assert.Equal("O número de colunas não pode ser menor que a posição de um campo.", exception.Message);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(100)]
    public void Constructor_SkippedLinesInRange_CreatesReading(int skippedLines)
    {
        Assert.Equal(skippedLines, Reading(skippedLines: skippedLines).SkippedLines);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(101)]
    public void Constructor_SkippedLinesOutOfRange_ThrowsDomainException(int skippedLines)
    {
        var exception = Assert.Throws<DomainException>(() => Reading(skippedLines: skippedLines));

        Assert.Equal("As linhas a ignorar devem ser de 0 a 100.", exception.Message);
    }

    [Fact]
    public void Constructor_WithoutDescriptionField_CreatesReading()
    {
        var reading = Reading(columnCount: 2, fields: [DateField(1), ValueField(2)]);

        Assert.Equal(2, reading.Fields.Count);
    }

    [Fact]
    public void Constructor_NullField_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => Reading(fields: [DateField(), null, ValueField()]));

        Assert.Equal("O campo do layout é obrigatório.", exception.Message);
    }

    [Fact]
    public void Constructor_TwoFieldsInTheSamePosition_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => Reading(fields: [DateField(1), DescriptionField(1), ValueField(3)]));

        Assert.Equal("Dois campos não podem ter a mesma posição.", exception.Message);
    }

    [Fact]
    public void Constructor_NoDateField_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => Reading(fields: [DescriptionField(1), ValueField(3)]));

        Assert.Equal("O layout deve ter exatamente um campo de data.", exception.Message);
    }

    [Fact]
    public void Constructor_TwoDateFields_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => Reading(columnCount: 4, fields: [DateField(1), DateField(2), ValueField(3)]));

        Assert.Equal("O layout deve ter exatamente um campo de data.", exception.Message);
    }

    [Fact]
    public void Constructor_NoValueField_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => Reading(fields: [DateField(1), DescriptionField(2)]));

        Assert.Equal("O layout deve ter exatamente um campo de valor.", exception.Message);
    }

    [Fact]
    public void Constructor_TwoValueFields_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => Reading(columnCount: 4, fields: [DateField(1), ValueField(2), ValueField(3)]));

        Assert.Equal("O layout deve ter exatamente um campo de valor.", exception.Message);
    }

    [Fact]
    public void Constructor_TwoDescriptionFields_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => Reading(columnCount: 4, fields: [DateField(1), DescriptionField(2), DescriptionField(3), ValueField(4)]));

        Assert.Equal("O layout pode ter no máximo um campo de descrição.", exception.Message);
    }

    [Fact]
    public void Constructor_NoFields_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => Reading(fields: []));
    }
}
