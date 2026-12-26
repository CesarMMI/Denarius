using Denarius.Domain.Imports;

namespace Denarius.Domain.Tests.Imports;

public class ImportLineReaderTests
{
    private const string Incomplete = "Linha incompleta.";
    private const string ExtraColumns = "Linha com colunas a mais.";
    private const string InvalidDate = "Data inválida.";
    private const string InvalidValue = "Valor inválido.";
    private const string ZeroMessage = "O valor da transação não pode ser zero.";
    private const string DecimalsMessage = "O valor da transação não pode ter mais que duas casas decimais.";
    private const string LimitMessage = "O valor da transação não pode passar de 9.999.999.999.999,99, para mais ou para menos.";
    private const string RequiredDescriptionMessage = "A descrição da transação é obrigatória.";
    private const string DescriptionMessage = "A descrição da transação não pode ter mais que 255 caracteres.";

    private static ImportLineReader Reader(
        ImportDateFormat dateFormat = ImportDateFormat.DayMonthYear,
        ImportValueFormat valueFormat = ImportValueFormat.CommaDecimal,
        bool invertSign = false)
    {
        ImportLayoutField[] fields =
        [
            new(1, ImportFieldDestination.Date, dateFormat),
            new(2, ImportFieldDestination.Description),
            new(3, ImportFieldDestination.Value, valueFormat: valueFormat)
        ];

        return new ImportLineReader(new DelimitedTextReading(";", 3, 0, false, invertSign, fields));
    }

    private static ImportRecord Record(params string[] cells) => new(7, cells);

    private static ImportLine ReadValue(string value, ImportValueFormat format = ImportValueFormat.CommaDecimal, bool invertSign = false)
        => Reader(valueFormat: format, invertSign: invertSign).Read(Record("05/11/2026", "X", value));

    private static ImportLine ReadDate(string date, ImportDateFormat format = ImportDateFormat.DayMonthYear)
        => Reader(dateFormat: format).Read(Record(date, "X", "1,00"));

    [Fact]
    public void Read_ValidRecord_ReturnsLine()
    {
        var line = Reader().Read(Record("05/11/2026", "PADARIA SÃO JOÃO", "-42,90"));

        Assert.True(line.IsValid);
        Assert.Equal(7, line.LineNumber);
        Assert.Equal(new DateOnly(2026, 11, 5), line.Date);
        Assert.Equal("PADARIA SÃO JOÃO", line.Description);
        Assert.Equal(-42.90m, line.Value?.Amount);
        Assert.Null(line.Error);
        Assert.False(line.LooksLikeBalance);
    }

    [Fact]
    public void Read_InvalidLine_HasOnlyTheErrorAndNoWarning()
    {
        var line = Reader().Read(Record("31/02/2026", "SALDO", "1,00"));

        Assert.False(line.IsValid);
        Assert.Equal(InvalidDate, line.Error);
        Assert.Null(line.Date);
        Assert.Null(line.Description);
        Assert.Null(line.Value);
        Assert.False(line.LooksLikeBalance);
    }

    // Columns

    [Fact]
    public void Read_UnmappedAndTrailingEmptyColumns_AreIgnored()
    {
        var reader = new ImportLineReader(new DelimitedTextReading(";", 5, 0, false, false,
            [new(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear), new(3, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal), new(4, ImportFieldDestination.Description)]));

        var line = reader.Read(Record("05/11/2026", "lixo", "-42,90", "PADARIA", ""));

        Assert.True(line.IsValid);
        Assert.Equal("PADARIA", line.Description);
    }

    [Theory]
    [InlineData("05/11/2026")]
    [InlineData("05/11/2026", "PADARIA")]
    public void Read_MissingValueColumn_IsIncomplete(params string[] cells)
        => Assert.Equal(Incomplete, Reader().Read(Record(cells)).Error);

    [Fact]
    public void Read_MissingDateColumn_IsIncomplete()
    {
        var reader = new ImportLineReader(new DelimitedTextReading(";", 3, 0, false, false,
            [new(3, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear), new(1, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal), new(2, ImportFieldDestination.Description)]));

        Assert.Equal(Incomplete, reader.Read(Record("1,00", "X")).Error);
    }

    [Fact]
    public void Read_MissingDescriptionColumn_IsIncomplete()
    {
        var reader = new ImportLineReader(new DelimitedTextReading(";", 3, 0, false, false,
            [new(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear), new(2, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal), new(3, ImportFieldDestination.Description)]));

        Assert.Equal(Incomplete, reader.Read(Record("05/11/2026", "1,00")).Error);
    }

    [Fact]
    public void Read_ExtraFilledColumn_IsExtraColumns()
        => Assert.Equal(ExtraColumns, Reader().Read(new ImportRecord(3, ["05/11/2026", "PADARIA", "-42,90"], HasExtraColumn: true)).Error);

    [Fact]
    public void Read_ErrorOrder_IncompleteThenExtraThenDateThenValue()
    {
        var reader = Reader();

        Assert.Equal(Incomplete, reader.Read(new ImportRecord(1, ["xx", "a"], true)).Error);
        Assert.Equal(ExtraColumns, reader.Read(new ImportRecord(1, ["xx", "a", "yy"], true)).Error);
        Assert.Equal(InvalidDate, reader.Read(Record("xx", "a", "yy")).Error);
        Assert.Equal(InvalidValue, reader.Read(Record("05/11/2026", "a", "yy")).Error);
        Assert.Equal(ZeroMessage, reader.Read(Record("05/11/2026", new string('a', 256), "0,00")).Error);
        Assert.Equal(DescriptionMessage, reader.Read(Record("05/11/2026", new string('a', 256), "1,00")).Error);
        Assert.Equal(InvalidDate, reader.Read(Record("xx", " ", "1,00")).Error);
        Assert.Equal(InvalidValue, reader.Read(Record("05/11/2026", " ", "yy")).Error);
        Assert.Equal(ZeroMessage, reader.Read(Record("05/11/2026", " ", "0,00")).Error);
        Assert.Equal(RequiredDescriptionMessage, reader.Read(Record("05/11/2026", " ", "1,00")).Error);
    }

    // Quotes without a pair

    [Fact]
    public void Read_QuotesThatJoinedLines_GivesTheLinesInTheReason()
    {
        var line = Reader().Read(new ImportRecord(12, ["05/11/2026", "BAR A;-1,00\n06/11/2026;PAO;-2,00\n07/11/2026;BAR B", "-3,00"], UnpairedQuoteEnd: 14));

        Assert.False(line.IsValid);
        Assert.Equal(12, line.LineNumber);
        Assert.Equal("Aspas sem par juntaram as linhas 12 a 14.", line.Error);
        Assert.Null(line.Date);
        Assert.Null(line.Description);
        Assert.Null(line.Value);
    }

    [Fact]
    public void Read_QuotesThatJoinedColumns_SaysSo()
    {
        var line = Reader().Read(new ImportRecord(12, ["05/11/2026", "BAR A;-1,00", "100,00"], UnpairedQuoteEnd: 12));

        Assert.Equal("Aspas sem par juntaram colunas desta linha.", line.Error);
    }

    [Fact]
    public void Read_QuotesWithoutAPair_ComeBeforeEveryOtherReasonAndHaveNoWarning()
    {
        const string joined = "Aspas sem par juntaram as linhas 1 a 2.";
        var reader = Reader();

        Assert.Equal(joined, reader.Read(new ImportRecord(1, ["xx"], true, 2)).Error);
        Assert.Equal(joined, reader.Read(new ImportRecord(1, ["xx", "a", "yy"], true, 2)).Error);
        Assert.Equal(joined, reader.Read(new ImportRecord(1, ["xx", " ", "0,00"], false, 2)).Error);
        Assert.False(reader.Read(new ImportRecord(1, ["05/11/2026", "SALDO", "1,00"], false, 2)).LooksLikeBalance);
    }

    // Blank

    [Theory]
    [InlineData(true, "")]
    [InlineData(true, "   ")]
    [InlineData(true, "", "", "")]
    [InlineData(true, "", " ", "\t")]
    [InlineData(false, "", "x")]
    [InlineData(false, " ")]
    public void IsBlank_FollowsTheRule(bool expected, params string[] cells)
        => Assert.Equal(expected, new ImportRecord(1, cells).IsBlank);

    [Fact]
    public void IsBlank_FilledExtraColumn_IsNotBlank()
        => Assert.False(new ImportRecord(1, ["", ""], HasExtraColumn: true).IsBlank);

    [Fact]
    public void IsBlank_NoCells_IsBlank()
        => Assert.True(new ImportRecord(1, []).IsBlank);

    // Dates

    [Theory]
    [InlineData("05/11/2026", 2026, 11, 5)]
    [InlineData("5/1/2026", 2026, 1, 5)]
    [InlineData("05/11/26", 2026, 11, 5)]
    [InlineData("5-11-2026", 2026, 11, 5)]
    [InlineData("05.11.2026", 2026, 11, 5)]
    [InlineData("  05/11/2026  ", 2026, 11, 5)]
    [InlineData("05/11/2026 10:30", 2026, 11, 5)]
    [InlineData("05/11/2026T10:30:00", 2026, 11, 5)]
    [InlineData("29/02/2028", 2028, 2, 29)]
    [InlineData("01/01/1900", 1900, 1, 1)]
    [InlineData("31/12/2999", 2999, 12, 31)]
    public void Read_DayMonthYear_ReadsDate(string text, int year, int month, int day)
        => Assert.Equal(new DateOnly(year, month, day), ReadDate(text).Date);

    [Theory]
    [InlineData("11/05/2026", 2026, 11, 5)]
    [InlineData("11-5-26", 2026, 11, 5)]
    public void Read_MonthDayYear_ReadsDate(string text, int year, int month, int day)
        => Assert.Equal(new DateOnly(year, month, day), ReadDate(text, ImportDateFormat.MonthDayYear).Date);

    [Theory]
    [InlineData("2026-11-05", 2026, 11, 5)]
    [InlineData("2026-11-05T10:30:00", 2026, 11, 5)]
    [InlineData("2026.11.5", 2026, 11, 5)]
    [InlineData("26/11/05", 2026, 11, 5)]
    public void Read_YearMonthDay_ReadsDate(string text, int year, int month, int day)
        => Assert.Equal(new DateOnly(year, month, day), ReadDate(text, ImportDateFormat.YearMonthDay).Date);

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("31/02/2026")]
    [InlineData("29/02/2027")]
    [InlineData("00/11/2026")]
    [InlineData("05/00/2026")]
    [InlineData("05/13/2026")]
    [InlineData("05/11-2026")]
    [InlineData("05/11")]
    [InlineData("05/11/2026/1")]
    [InlineData("005/11/2026")]
    [InlineData("05/11/202")]
    [InlineData("05/11/20266")]
    [InlineData("05/11/1899")]
    [InlineData("05/11/3000")]
    [InlineData("05/11/0000")]
    [InlineData("a5/11/2026")]
    [InlineData("0５/11/2026")]
    [InlineData("-5/11/2026")]
    [InlineData("05 /11/2026")]
    [InlineData("05/11/2026x")]
    [InlineData("05112026")]
    [InlineData("T05/11/2026")]
    public void Read_DayMonthYear_InvalidDate(string text)
        => Assert.Equal(InvalidDate, ReadDate(text).Error);

    [Fact]
    public void Read_YearMonthDay_DayFirstTextIsNotAccepted()
        => Assert.Equal(InvalidDate, ReadDate("2026/13/05", ImportDateFormat.YearMonthDay).Error);

    // Values

    [Theory]
    [InlineData("42,90", 42.90)]
    [InlineData("-42,90", -42.90)]
    [InlineData("+42,90", 42.90)]
    [InlineData("−42,90", -42.90)]
    [InlineData("42", 42)]
    [InlineData("0,5", 0.5)]
    [InlineData("1.234,56", 1234.56)]
    [InlineData("1.234.567,89", 1234567.89)]
    [InlineData("1234,56", 1234.56)]
    [InlineData("1.234", 1234)]
    [InlineData("  42,90  ", 42.90)]
    [InlineData(" 42,90 ", 42.90)]
    [InlineData("- 42,90", -42.90)]
    [InlineData("R$ 42,90", 42.90)]
    [InlineData("R$42,90", 42.90)]
    [InlineData("-R$ 42,90", -42.90)]
    [InlineData("- R$ 42,90", -42.90)]
    [InlineData("R$ -42,90", -42.90)]
    [InlineData("R$ - 42,90", -42.90)]
    [InlineData("R$ - 42,90", -42.90)]
    [InlineData("(42,90)", -42.90)]
    [InlineData("( R$ 42,90 )", -42.90)]
    [InlineData("42,900", 42.90)]
    [InlineData("007,50", 7.50)]
    [InlineData("9.999.999.999.999,99", 9999999999999.99)]
    public void Read_CommaDecimal_ReadsValue(string text, double expected)
        => Assert.Equal((decimal)expected, ReadValue(text).Value?.Amount);

    [Theory]
    [InlineData("42.90", 42.90)]
    [InlineData("-1,234.56", -1234.56)]
    [InlineData("1,234", 1234)]
    [InlineData("1234.5", 1234.5)]
    [InlineData("(R$ 1,234.56)", -1234.56)]
    public void Read_DotDecimal_ReadsValue(string text, double expected)
        => Assert.Equal((decimal)expected, ReadValue(text, ImportValueFormat.DotDecimal).Value?.Amount);

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("abc")]
    [InlineData("42,90-")]
    [InlineData("42,90 D")]
    [InlineData("+-42,90")]
    [InlineData("--42,90")]
    [InlineData("-(42,90)")]
    [InlineData("(-42,90)")]
    [InlineData("(42,90")]
    [InlineData("42,90)")]
    [InlineData("R$ R$ 42,90")]
    [InlineData("R$")]
    [InlineData("-")]
    [InlineData("42.90")]
    [InlineData("1.23,45")]
    [InlineData("1.2345,00")]
    [InlineData(".234,00")]
    [InlineData("42,")]
    [InlineData(",90")]
    [InlineData("4 2,90")]
    [InlineData("42,9 0")]
    [InlineData("42,90,10")]
    [InlineData("1e3")]
    [InlineData("４2,90")]
    [InlineData("-R$ -42,90")]
    public void Read_CommaDecimal_InvalidValue(string text)
        => Assert.Equal(InvalidValue, ReadValue(text).Error);

    [Theory]
    [InlineData("42,90")]
    [InlineData("1.234,56")]
    [InlineData("1,23.45")]
    public void Read_DotDecimal_InvalidValue(string text)
        => Assert.Equal(InvalidValue, ReadValue(text, ImportValueFormat.DotDecimal).Error);

    [Theory]
    [InlineData("0")]
    [InlineData("0,00")]
    [InlineData("-0,00")]
    [InlineData("0,00000")]
    [InlineData("000.000,00")]
    public void Read_ZeroValue_UsesTheTransactionRule(string text)
        => Assert.Equal(ZeroMessage, ReadValue(text).Error);

    [Theory]
    [InlineData("42,901")]
    [InlineData("0,001")]
    [InlineData("1,23456")]
    [InlineData("0,00001")]
    [InlineData("12345678901234567890123456789012345678901234567890,12345")]
    public void Read_TooManyDecimals_UsesTheTransactionRule(string text)
        => Assert.Equal(DecimalsMessage, ReadValue(text).Error);

    [Theory]
    [InlineData("10.000.000.000.000,00")]
    [InlineData("9.999.999.999.999,991")]
    [InlineData("-10.000.000.000.000,00")]
    [InlineData("1234567890123456789012345678901234567890,00")]
    [InlineData("1234567890123456789012345678901234567890")]
    [InlineData("-79228162514264337593543950336")]
    public void Read_AboveTheLimit_UsesTheTransactionRule(string text)
    {
        var error = ReadValue(text).Error;

        // 9.999.999.999.999,991 has three decimals: the decimals rule comes first.
        Assert.Equal(text == "9.999.999.999.999,991" ? DecimalsMessage : LimitMessage, error);
    }

    [Fact]
    public void Read_VeryLongNumber_DoesNotThrowAndDoesNotEchoTheText()
    {
        var text = new string('9', 5000) + ",99";

        var line = ReadValue(text);

        Assert.Equal(LimitMessage, line.Error);
    }

    [Fact]
    public void Read_LeadingZerosBeyondLimitDigits_AreNotTheLimit()
        => Assert.Equal(7m, ReadValue(new string('0', 40) + "7").Value?.Amount);

    [Theory]
    [InlineData("120,00", -120.00)]
    [InlineData("-120,00", 120.00)]
    [InlineData("(120,00)", 120.00)]
    public void Read_InvertSign_InvertsTheValue(string text, double expected)
        => Assert.Equal((decimal)expected, ReadValue(text, invertSign: true).Value?.Amount);

    [Fact]
    public void Read_InvertSign_AppliesTheRulesAfterInverting()
    {
        Assert.Equal(ZeroMessage, ReadValue("0,00", invertSign: true).Error);
        Assert.Equal(LimitMessage, ReadValue("-10.000.000.000.000,00", invertSign: true).Error);
        Assert.Equal(InvalidValue, ReadValue("abc", invertSign: true).Error);
    }

    // Description

    [Fact]
    public void Read_Description_ReplacesBreaksAndTabsWithSpaceAndTrims()
    {
        var line = Reader().Read(Record("05/11/2026", "  PADARIA\r\nSÃO\tJOÃO\n  ", "1,00"));

        Assert.Equal("PADARIA  SÃO JOÃO", line.Description);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("\t\r\n")]
    public void Read_BlankDescription_IsInvalidByTheTransactionRule(string text)
    {
        var line = Reader().Read(Record("05/11/2026", text, "1,00"));

        Assert.Equal(RequiredDescriptionMessage, line.Error);
        Assert.Null(line.Date);
        Assert.Null(line.Description);
        Assert.Null(line.Value);
    }

    [Fact]
    public void Read_Description255Characters_IsValid()
        => Assert.True(Reader().Read(Record("05/11/2026", new string('a', 255), "1,00")).IsValid);

    [Fact]
    public void Read_Description256Characters_UsesTheTransactionRule()
        => Assert.Equal(DescriptionMessage, Reader().Read(Record("05/11/2026", new string('a', 256), "1,00")).Error);

    [Fact]
    public void Read_DescriptionLongOnlyBecauseOfEdgeSpaces_IsValid()
        => Assert.True(Reader().Read(Record("05/11/2026", "  " + new string('a', 255) + "\t", "1,00")).IsValid);

    // Balance

    [Theory]
    [InlineData("SALDO ANTERIOR")]
    [InlineData("saldo do dia")]
    [InlineData("Saldo")]
    [InlineData("S A L D O")]
    [InlineData("s a l d o parcial")]
    [InlineData("SALDOS DO MÊS")]
    [InlineData("  SALDO")]
    public void Read_BalanceDescription_WarnsAndStaysValid(string description)
    {
        var line = Reader().Read(Record("04/11/2026", description, "1.500,00"));

        Assert.True(line.IsValid);
        Assert.True(line.LooksLikeBalance);
    }

    [Theory]
    [InlineData("PADARIA SALDO")]
    [InlineData("SALD")]
    [InlineData("SA LDO")]
    [InlineData("S  A L D O")]
    [InlineData("")]
    public void Read_NotBalanceDescription_DoesNotWarn(string description)
        => Assert.False(Reader().Read(Record("04/11/2026", description, "1,00")).LooksLikeBalance);

    [Fact]
    public void Read_BalanceOutsideTheDescriptionColumn_DoesNotWarn()
    {
        var reader = new ImportLineReader(new DelimitedTextReading(";", 4, 0, false, false,
            [new(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear), new(3, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal), new(4, ImportFieldDestination.Description)]));

        Assert.False(reader.Read(Record("04/11/2026", "SALDO", "1,00", "PADARIA")).LooksLikeBalance);
    }

    [Fact]
    public void Read_InvalidBalanceLine_HasNoWarning()
        => Assert.False(Reader().Read(Record("04/11/2026", "SALDO", "abc")).LooksLikeBalance);
}
