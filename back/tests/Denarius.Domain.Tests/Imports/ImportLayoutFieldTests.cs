using Denarius.Domain.Exceptions;
using Denarius.Domain.Imports;

namespace Denarius.Domain.Tests.Imports;

public class ImportLayoutFieldTests
{
    [Fact]
    public void Constructor_DateFieldWithDateFormat_CreatesField()
    {
        var field = new ImportLayoutField(1, ImportFieldDestination.Date, ImportDateFormat.YearMonthDay);

        Assert.Equal(1, field.Position);
        Assert.Equal(ImportFieldDestination.Date, field.Destination);
        Assert.Equal(ImportDateFormat.YearMonthDay, field.DateFormat);
        Assert.Null(field.ValueFormat);
    }

    [Fact]
    public void Constructor_ValueFieldWithValueFormat_CreatesField()
    {
        var field = new ImportLayoutField(3, ImportFieldDestination.Value, valueFormat: ImportValueFormat.DotDecimal);

        Assert.Equal(ImportValueFormat.DotDecimal, field.ValueFormat);
        Assert.Null(field.DateFormat);
    }

    [Fact]
    public void Constructor_DescriptionFieldWithoutFormat_CreatesField()
    {
        var field = new ImportLayoutField(2, ImportFieldDestination.Description);

        Assert.Null(field.DateFormat);
        Assert.Null(field.ValueFormat);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(100)]
    public void Constructor_PositionAtTheLimits_CreatesField(int position)
    {
        Assert.Equal(position, new ImportLayoutField(position, ImportFieldDestination.Description).Position);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(101)]
    public void Constructor_PositionOutOfRange_ThrowsDomainException(int position)
    {
        var exception = Assert.Throws<DomainException>(() => new ImportLayoutField(position, ImportFieldDestination.Description));

        Assert.Equal("A posição de um campo deve ser de 1 a 100.", exception.Message);
    }

    [Fact]
    public void Constructor_DateFieldWithoutDateFormat_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => new ImportLayoutField(1, ImportFieldDestination.Date));

        Assert.Equal("O campo de data precisa do formato da data.", exception.Message);
    }

    [Fact]
    public void Constructor_ValueFieldWithoutValueFormat_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => new ImportLayoutField(1, ImportFieldDestination.Value));

        Assert.Equal("O campo de valor precisa do formato do valor.", exception.Message);
    }

    [Theory]
    [InlineData(ImportFieldDestination.Description)]
    [InlineData(ImportFieldDestination.Value)]
    public void Constructor_DateFormatOnAFieldThatIsNotADate_ThrowsDomainException(ImportFieldDestination destination)
    {
        var valueFormat = destination == ImportFieldDestination.Value ? ImportValueFormat.CommaDecimal : (ImportValueFormat?)null;

        var exception = Assert.Throws<DomainException>(() => new ImportLayoutField(1, destination, ImportDateFormat.DayMonthYear, valueFormat));

        Assert.Equal("Só o campo de data tem formato da data.", exception.Message);
    }

    [Theory]
    [InlineData(ImportFieldDestination.Description)]
    [InlineData(ImportFieldDestination.Date)]
    public void Constructor_ValueFormatOnAFieldThatIsNotAValue_ThrowsDomainException(ImportFieldDestination destination)
    {
        var dateFormat = destination == ImportFieldDestination.Date ? ImportDateFormat.DayMonthYear : (ImportDateFormat?)null;

        var exception = Assert.Throws<DomainException>(() => new ImportLayoutField(1, destination, dateFormat, ImportValueFormat.CommaDecimal));

        Assert.Equal("Só o campo de valor tem formato do valor.", exception.Message);
    }

    [Fact]
    public void Equality_SameData_AreEqual()
    {
        Assert.Equal(
            new ImportLayoutField(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear),
            new ImportLayoutField(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear));
    }
}
