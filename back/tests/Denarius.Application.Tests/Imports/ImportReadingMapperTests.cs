using Denarius.Application.Imports;
using Denarius.Application.Tests.Imports.Layouts;
using Denarius.Domain.Shared;
using DomainImports = Denarius.Domain.Imports;

namespace Denarius.Application.Tests.Imports;

public class ImportReadingMapperTests
{
    [Fact]
    public void ToDomain_DelimitedText_MapsEveryPart()
    {
        var input = ImportLayoutTestData.Reading(separator: "\t", columnCount: 4, skippedLines: 2, hasHeader: true, invertSign: true);

        var reading = Assert.IsType<DomainImports.DelimitedTextReading>(input.ToDomain());

        Assert.Equal("\t", reading.Separator);
        Assert.Equal(4, reading.ColumnCount);
        Assert.Equal(2, reading.SkippedLines);
        Assert.True(reading.HasHeader);
        Assert.True(reading.InvertSign);
        Assert.Equal(
        [
            new DomainImports.ImportLayoutField(1, DomainImports.ImportFieldDestination.Date, DomainImports.ImportDateFormat.DayMonthYear),
            new DomainImports.ImportLayoutField(2, DomainImports.ImportFieldDestination.Description),
            new DomainImports.ImportLayoutField(3, DomainImports.ImportFieldDestination.Value, valueFormat: DomainImports.ImportValueFormat.CommaDecimal)
        ], reading.Fields);
    }

    [Theory]
    [InlineData(ImportDateFormat.DayMonthYear, DomainImports.ImportDateFormat.DayMonthYear)]
    [InlineData(ImportDateFormat.MonthDayYear, DomainImports.ImportDateFormat.MonthDayYear)]
    [InlineData(ImportDateFormat.YearMonthDay, DomainImports.ImportDateFormat.YearMonthDay)]
    public void ToDomain_DateFormats_AreMapped(ImportDateFormat format, DomainImports.ImportDateFormat expected)
    {
        var fields = new ImportLayoutFieldInput?[]
        {
            new(1, ImportFieldDestination.Date, format),
            new(2, ImportFieldDestination.Value, ValueFormat: ImportValueFormat.DotDecimal),
            new(3, ImportFieldDestination.Description)
        };

        var reading = ImportLayoutTestData.Reading(fields: fields).ToDomain();

        Assert.Equal(expected, reading.Fields[0].DateFormat);
        Assert.Equal(DomainImports.ImportValueFormat.DotDecimal, reading.Fields[1].ValueFormat);
    }

    [Fact]
    public void ToDomain_DelimitedTextWithoutOptions_ThrowsDomainException()
    {
        var input = ImportLayoutTestData.Reading() with { DelimitedText = null };

        var exception = Assert.Throws<DomainException>(() => input.ToDomain());

        Assert.Equal("As opções do texto delimitado são obrigatórias.", exception.Message);
    }

    [Fact]
    public void ToDomain_NullField_ThrowsDomainException()
    {
        var input = ImportLayoutTestData.Reading(fields: [null]);

        var exception = Assert.Throws<DomainException>(() => input.ToDomain());

        Assert.Equal("O campo do layout é obrigatório.", exception.Message);
    }

    [Fact]
    public void ToDomain_NullFields_ThrowsTheDomainRuleOfTheDateField()
    {
        var input = ImportLayoutTestData.Reading() with { Fields = null };

        var exception = Assert.Throws<DomainException>(() => input.ToDomain());

        Assert.Equal("O layout deve ter exatamente um campo de data.", exception.Message);
    }

    [Fact]
    public void ToDomain_InvalidSeparator_ThrowsTheDomainException()
    {
        Assert.Throws<DomainException>(() => ImportLayoutTestData.Reading(separator: "ab").ToDomain());
    }

    [Fact]
    public void ToInput_ListsTheFieldsByPositionAndKeepsEverythingElse()
    {
        var layout = ImportLayoutTestData.Layout();

        var input = layout.ToInput();

        Assert.Equal(ImportFormat.DelimitedText, input.Format);
        Assert.Equal(new DelimitedTextOptionsInput(";", 3), input.DelimitedText);
        Assert.Equal(1, input.SkippedLines);
        Assert.True(input.HasHeader);
        Assert.False(input.InvertSign);
        Assert.Equal([1, 2, 3], input.Fields!.Select(f => f!.Position));
        Assert.Equal(ImportDateFormat.YearMonthDay, input.Fields![0]!.DateFormat);
        Assert.Equal(ImportValueFormat.DotDecimal, input.Fields[2]!.ValueFormat);
    }

    [Fact]
    public void ToDomain_NullDefinition_ThrowsDomainException()
    {
        ImportReadingInput? input = null;

        var exception = Assert.Throws<DomainException>(() => input!.ToDomain());

        Assert.Equal("A definição da leitura é obrigatória.", exception.Message);
    }
}
