using System.Text;
using Denarius.Application.Imports.Preview;
using Denarius.Application.Shared;
using Denarius.Domain.Imports;
using Denarius.Infrastructure.Imports;
using Xunit.Abstractions;

namespace Denarius.Infrastructure.Tests.Imports;

public class DelimitedTextReaderTests(ITestOutputHelper output)
{
    private const long FileSize = 5_242_880;

    private readonly DelimitedTextReader _reader = new();

    private static DelimitedTextReading Reading(string separator = ";", int columns = 3, int skipped = 0, bool header = false)
        => new(separator, columns, skipped, header, false,
        [
            new ImportLayoutField(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear),
            new ImportLayoutField(2, ImportFieldDestination.Description),
            new ImportLayoutField(3, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal),
        ]);

    private List<ImportRecord> Read(byte[] bytes, DelimitedTextReading? reading = null)
        => _reader.Read(bytes, reading ?? Reading()).ToList();

    private List<ImportRecord> Read(string text, DelimitedTextReading? reading = null)
        => Read(Encoding.UTF8.GetBytes(text), reading);

    private static string Describe(ImportRecord record)
        => $"{record.LineNumber}:{string.Join('|', record.Cells)}{(record.HasExtraColumn ? "+" : "")}";

    private static string[] Describe(IEnumerable<ImportRecord> records) => records.Select(Describe).ToArray();

    private static byte[] Concat(params byte[][] parts) => parts.SelectMany(part => part).ToArray();

    // Encodings

    [Fact]
    public void Read_Utf8WithoutBom_DecodesAccents()
    {
        var records = Read("05/11/2026;PADARIA SÃO JOÃO;-42,90");

        Assert.Equal(["1:05/11/2026|PADARIA SÃO JOÃO|-42,90"], Describe(records));
    }

    [Fact]
    public void Read_Utf8WithBom_DropsTheBom()
    {
        var bytes = Concat([0xEF, 0xBB, 0xBF], Encoding.UTF8.GetBytes("05/11/2026;SÃO;-1,00"));

        Assert.Equal(["1:05/11/2026|SÃO|-1,00"], Describe(Read(bytes)));
    }

    [Fact]
    public void Read_Windows1252_DecodesAccents()
    {
        var bytes = Encoding.Latin1.GetBytes("05/11/2026;PADARIA SÃO JOÃO;-42,90");

        Assert.Equal(["1:05/11/2026|PADARIA SÃO JOÃO|-42,90"], Describe(Read(bytes)));
    }

    [Fact]
    public void Read_Windows1252_DecodesTheCharactersOfTheHighRange()
    {
        // 0x80 euro, 0x93 and 0x94 curly quotes, 0x99 trade mark, 0x9F Y with diaeresis.
        var bytes = Concat([0x80, 0x20, 0x93, 0x41, 0x94, 0x20, 0x99, 0x20, 0x9F]);

        Assert.Equal(["1:€ “A” ™ Ÿ"], Describe(Read(bytes)));
    }

    [Fact]
    public void Read_InvalidUtf8WithoutBom_FallsBackToWindows1252()
    {
        // 0xC3 followed by 0x4F is not UTF-8, but it is "ÃO" in Windows-1252.
        var bytes = Concat(Encoding.ASCII.GetBytes("a;S"), [0xC3, 0x4F], Encoding.ASCII.GetBytes(";c"));

        Assert.Equal(["1:a|SÃO|c"], Describe(Read(bytes)));
    }

    [Fact]
    public void Read_BomWithInvalidUtf8_IsNotLegibleWithTheLine()
    {
        var bytes = Concat([0xEF, 0xBB, 0xBF], Encoding.ASCII.GetBytes("a;b;c\na;S"), [0xC3, 0x4F], Encoding.ASCII.GetBytes(";c"));

        var exception = Assert.Throws<AppException>(() => _reader.Read(bytes, Reading()));

        Assert.Equal("O arquivo não é um texto legível (linha 2).", exception.Message);
    }

    [Theory]
    [InlineData(0x81)]
    [InlineData(0x8D)]
    [InlineData(0x8F)]
    [InlineData(0x90)]
    [InlineData(0x9D)]
    public void Read_Windows1252WithAByteWithoutCharacter_IsNotLegibleWithTheLine(byte value)
    {
        var bytes = Concat(Encoding.ASCII.GetBytes("a;b;c\r\nx;"), [value], Encoding.ASCII.GetBytes(";z"));

        var exception = Assert.Throws<AppException>(() => _reader.Read(bytes, Reading()));

        Assert.Equal("O arquivo não é um texto legível (linha 2).", exception.Message);
    }

    // Control characters

    [Theory]
    [InlineData("a;b\u0000;c", 1)]
    [InlineData("a;b;c\nx;\u0001;c", 2)]
    [InlineData("a;b;c\r\nx;y;c\r\n\u0008", 3)]
    [InlineData("a;b;c\rx;y;c\r\u001F", 3)]
    [InlineData("a;b;c\nx;\u007F;c", 2)]
    [InlineData("a;b;c\nx;\u0085;c", 2)]
    [InlineData("a;b;c\nx;\u009F;c", 2)]
    [InlineData("a;\u001A;c", 1)]
    [InlineData("a;b;c\n\n\nx;y;\u000B", 4)]
    public void Read_ControlCharacter_IsNotLegibleWithTheLineOfTheFirstOne(string text, int line)
    {
        var exception = Assert.Throws<AppException>(() => _reader.Read(Encoding.UTF8.GetBytes(text), Reading()));

        Assert.Equal($"O arquivo não é um texto legível (linha {line}).", exception.Message);
    }

    [Fact]
    public void Read_ControlCharacterInTheSkippedLines_IsStillNotLegible()
    {
        var exception = Assert.Throws<AppException>(() => _reader.Read(Encoding.UTF8.GetBytes("agência\u0000\na;b;c"), Reading(skipped: 1)));

        Assert.Equal("O arquivo não é um texto legível (linha 1).", exception.Message);
    }

    [Fact]
    public void Read_TabLfAndCr_AreLegible()
    {
        var records = Read("a;b\tc;d\ne;f;g\rh;i;j");

        Assert.Equal(["1:a|b\tc|d", "2:e|f|g", "3:h|i|j"], Describe(records));
    }

    [Fact]
    public void Read_ASingle0x1AAtTheEnd_IsIgnored()
    {
        Assert.Equal(["1:a|b|c", "2:d|e|f"], Describe(Read("a;b;c\nd;e;f\u001A")));
        Assert.Equal(["1:a|b|c", "2:d|e|f"], Describe(Read("a;b;c\nd;e;f\n\u001A")));
        Assert.Equal(["1:a|b|c"], Describe(Read(Concat(Encoding.ASCII.GetBytes("a;b;c"), [0x1A]))));
    }

    [Fact]
    public void Read_Two0x1AAtTheEnd_AreNotLegible()
    {
        var exception = Assert.Throws<AppException>(() => _reader.Read(Encoding.UTF8.GetBytes("a;b;c\n\u001A\u001A"), Reading()));

        Assert.Equal("O arquivo não é um texto legível (linha 2).", exception.Message);
    }

    [Fact]
    public void Read_NotLegible_NeverRepeatsTheContent()
    {
        var bytes = Concat(Encoding.ASCII.GetBytes("MARCADOR-UNICO-42;"), [0x00], Encoding.ASCII.GetBytes(";x"));

        var exception = Assert.Throws<AppException>(() => _reader.Read(bytes, Reading()));

        Assert.DoesNotContain("MARCADOR", exception.Message);
        Assert.Equal("O arquivo não é um texto legível (linha 1).", exception.Message);
    }

    [Fact]
    public void Read_ABinaryFile_IsNotLegible()
    {
        var bytes = Concat(Encoding.ASCII.GetBytes("%PDF-1.7\n"), [0x00, 0x01, 0x02, 0xFF, 0xFE]);

        Assert.Throws<AppException>(() => _reader.Read(bytes, Reading()));
    }

    // Lines

    [Fact]
    public void Read_CrlfLfAndCr_SeparateTheLines()
    {
        Assert.Equal(["1:a|b|c", "2:d|e|f", "3:g|h|i", "4:j|k|l"], Describe(Read("a;b;c\r\nd;e;f\ng;h;i\rj;k;l\r\n")));
    }

    [Fact]
    public void Read_EmptyFile_HasNoRecords()
    {
        Assert.Empty(Read(""));
        Assert.Empty(Read("\n\n"));
    }

    [Fact]
    public void Read_BlankLines_AreNotReturnedAndTheNumbersCountThem()
    {
        var records = Read("a;b;c\n\n   \n;;;\n; ;\n\"\";\"\"\n\t\nd;e;f\n \r\n");

        Assert.Equal(["1:a|b|c", "8:d|e|f"], Describe(records));
    }

    [Fact]
    public void Read_AQuotedLineBreak_IsContentAndNotBlank()
    {
        // Only the spaces and tabs at the ends are ignored when checking whether a cell is empty.
        var records = Read("\"\n\"\na;b;c");

        Assert.Equal(["1:\n", "3:a|b|c"], Describe(records));
    }

    [Fact]
    public void Read_SkippedLines_AreDiscardedAsTextAndStillCounted()
    {
        var records = Read("agência \"1234\nconta;\n\nData;Histórico;Valor\na;b;c", Reading(skipped: 3));

        Assert.Equal(["4:Data|Histórico|Valor", "5:a|b|c"], Describe(records));
    }

    [Fact]
    public void Read_SkippedLinesWithAnUnclosedQuote_AreNotRead()
    {
        var records = Read("\"aberta\na;b;c", Reading(skipped: 1));

        Assert.Equal(["2:a|b|c"], Describe(records));
    }

    [Fact]
    public void Read_SkippedLinesWithCrlfAndCr_CountEachOnce()
    {
        var records = Read("x\r\ny\rz\nA;b;c", Reading(skipped: 3));

        Assert.Equal(["4:A|b|c"], Describe(records));
    }

    [Fact]
    public void Read_MoreSkippedLinesThanTheFile_HasNoRecords()
    {
        Assert.Empty(Read("a;b;c\nd;e;f", Reading(skipped: 5)));
    }

    // Columns

    [Fact]
    public void Read_FewerColumnsThanTheLayout_ReturnsOnlyThePresentOnes()
    {
        Assert.Equal(["1:a|b", "2:a"], Describe(Read("a;b\na")));
    }

    [Fact]
    public void Read_AnEmptyColumnPastTheCount_IsIgnored()
    {
        var records = Read("05/11/2026;PADARIA;-42,90;\n05/11/2026;PADARIA;-42,90;;; ;\t;");

        Assert.Equal(["1:05/11/2026|PADARIA|-42,90", "2:05/11/2026|PADARIA|-42,90"], Describe(records));
    }

    [Fact]
    public void Read_AFilledColumnPastTheCount_MarksTheRecord()
    {
        var records = Read("05/11/2026;PADARIA;SÃO JOÃO;-42,90\nx;y;z;;;w");

        Assert.Equal(["1:05/11/2026|PADARIA|SÃO JOÃO+", "2:x|y|z+"], Describe(records));
    }

    [Fact]
    public void Read_AQuotedColumnPastTheCount_IsFilledOnlyWithContent()
    {
        var records = Read("a;b;c;\"\"\na;b;c;\" \"\na;b;c;\"x\"\na;b;c;\"\"\"\"");

        Assert.Equal(["1:a|b|c", "2:a|b|c", "3:a|b|c+", "4:a|b|c+"], Describe(records));
    }

    [Fact]
    public void Read_ANonBreakingSpace_IsContentAndNotBlank()
    {
        var records = Read("\u00a0\na;b;c");

        Assert.Equal(["1:\u00a0", "2:a|b|c"], Describe(records));
    }

    [Fact]
    public void Read_ARecordWithOnlyAnExtraColumnFilled_IsNotBlank()
    {
        var records = Read(";;;x");

        Assert.Equal(["1:||+"], Describe(records));
    }

    [Fact]
    public void Read_ATabSeparator_SplitsTheColumns()
    {
        Assert.Equal(["1:a|b c|d"], Describe(Read("a\tb c\td", Reading("\t"))));
    }

    [Fact]
    public void Read_AnEmojiSeparatorOfTwoUtf16Units_SplitsTheColumns()
    {
        Assert.Equal(["1:a|b|c;d"], Describe(Read("a😀b😀c;d", Reading("😀"))));
    }

    [Fact]
    public void Read_ASeparatorThatAlsoAppearsInTheDate_SplitsTheDate()
    {
        var records = Read("05/11/2026/PADARIA/-42,90", Reading("/", columns: 3));

        Assert.Equal(["1:05|11|2026+"], Describe(records));
    }

    // Quotes

    [Fact]
    public void Read_QuotedCells_LoseTheQuotes()
    {
        Assert.Equal(["1:05/11/2026||-42,90"], Describe(Read("\"05/11/2026\";\"\";\"-42,90\"")));
    }

    [Fact]
    public void Read_AQuotedCell_CanHaveTheSeparatorAndLineBreaks()
    {
        var records = Read("\"a;b\";\"linha 1\r\nlinha 2\nlinha 3\";c\nd;e;f");

        Assert.Equal(["1:a;b|linha 1\r\nlinha 2\nlinha 3|c", "4:d|e|f"], Describe(records));
    }

    [Fact]
    public void Read_DoubledQuotes_AreOneQuote()
    {
        Assert.Equal(["1:ele disse \"oi\"|\"|c"], Describe(Read("\"ele disse \"\"oi\"\"\";\"\"\"\";c")));
    }

    [Fact]
    public void Read_TextAfterTheClosingQuote_IsPartOfTheCell()
    {
        Assert.Equal(["1:abcdef|x|y"], Describe(Read("\"abc\"def;x;y")));
        Assert.Equal(["1:ab c d|x|y"], Describe(Read("\"ab\" c d;x;y")));
        Assert.Equal(["1:abx\"y|z|w"], Describe(Read("\"ab\"x\"y;z;w")));
    }

    [Fact]
    public void Read_ACellThatDoesNotStartWithAQuote_ReadsTheQuotesAsText()
    {
        Assert.Equal(["1:ab\"cd|x|y"], Describe(Read("ab\"cd;x;y")));
        Assert.Equal(["1: \"abc\"|x|y"], Describe(Read(" \"abc\";x;y")));
        Assert.Equal(["1: \"a|b\"|y"], Describe(Read(" \"a;b\";y")));
    }

    [Fact]
    public void Read_AQuoteOpensOnlyAtTheStartOfACell()
    {
        // The second quote of the first cell is text; the cell after the separator opens one that closes.
        Assert.Equal(["1:a\"b|c;d|e"], Describe(Read("a\"b;\"c;d\";e")));
    }

    [Fact]
    public void Read_ARecordWithAQuotedLineBreak_NumbersTheNextRecordByPhysicalLine()
    {
        var records = Read("a;\"x\ny\r\nz\rw\";c\nd;e;f");

        Assert.Equal(["1:a|x\ny\r\nz\rw|c", "5:d|e|f"], Describe(records));
    }

    [Fact]
    public void Read_AnUnclosedQuote_FailsWithTheLineWhereItOpens()
    {
        var records = _reader.Read(Encoding.UTF8.GetBytes("a;b;c\nd;\"e;f\ng;h;i\n"), Reading());

        var exception = Assert.Throws<AppException>(() => records.ToList());

        Assert.Equal("O arquivo tem aspas sem fechamento na linha 2.", exception.Message);
    }

    [Fact]
    public void Read_AnUnclosedQuote_IsFoundWhileEnumeratingAndTheRecordsBeforeItComeFirst()
    {
        var records = _reader.Read(Encoding.UTF8.GetBytes("a;b;c\nd;e;\"f"), Reading());

        using var enumerator = records.GetEnumerator();

        Assert.True(enumerator.MoveNext());
        Assert.Equal("1:a|b|c", Describe(enumerator.Current));
        Assert.Throws<AppException>(() => enumerator.MoveNext());
    }

    [Fact]
    public void Read_AnUnclosedQuoteInAnExtraColumn_Fails()
    {
        var records = _reader.Read(Encoding.UTF8.GetBytes("\n\na;b;c;\"d"), Reading());

        var exception = Assert.Throws<AppException>(() => records.ToList());

        Assert.Equal("O arquivo tem aspas sem fechamento na linha 3.", exception.Message);
    }

    [Fact]
    public void Read_AQuoteClosedByTheLastCharacter_IsClosed()
    {
        Assert.Equal(["1:a|b|c"], Describe(Read("a;b;\"c\"")));
    }

    [Fact]
    public void Read_AnUnclosedQuote_NeverRepeatsTheContent()
    {
        var records = _reader.Read(Encoding.UTF8.GetBytes("a;\"MARCADOR-UNICO-42;c"), Reading());

        var exception = Assert.Throws<AppException>(() => records.ToList());

        Assert.DoesNotContain("MARCADOR", exception.Message);
    }

    // Quotes without a pair (FR-038): two of a line break, the separator and text after the closing quote

    [Theory]
    [InlineData("a;\"x\ny;z\";c", 2)]
    [InlineData("a;\"x\ny\"z;c", 2)]
    [InlineData("a;\"x;y\"z;c", 1)]
    [InlineData("a;\"x;\ny\"z;c", 2)]
    [InlineData("a;\"x;y\r\nz\r\nw\";c", 3)]
    [InlineData("a;\"x;y\rz\";c", 2)]
    [InlineData("\"x;y\"z;b;c", 1)]
    [InlineData("a;b;\"x;y\"z", 1)]
    [InlineData("a;b;c;\"x;y\"z", 1)]
    [InlineData("a;b;c;\"\n;\"", 2)]
    public void Read_TwoSignsInAQuotedCell_MarksTheRecordWithItsLastLine(string text, int lastLine)
    {
        var records = Read(text + "\nd;e;f");

        Assert.Equal([lastLine, null], records.Select(record => record.UnpairedQuoteEnd));
        Assert.Equal([1, lastLine + 1], records.Select(record => record.LineNumber));
    }

    [Theory]
    [InlineData("a;\"nota 1\nnota 2\";c")]
    [InlineData("a;\"A; B\";c")]
    [InlineData("a;\"BAR DO ZE\" LTDA;c")]
    [InlineData("a;\"x\ny\"  \t;c")]
    [InlineData("a;\"x;y\" ;c")]
    [InlineData("a;\"ele disse \"\"oi\"\"\";c")]
    [InlineData("a;\"x\ny\";\"z;w\"")]
    [InlineData("a;x\"y;z\"w;c")]
    public void Read_OneSignOrNoneInEachCell_DoesNotMarkTheRecord(string text)
        => Assert.Null(Assert.Single(Read(text)).UnpairedQuoteEnd);

    [Fact]
    public void Read_ALineBreakInALaterCell_CountsInTheLastLineOfTheRecord()
        => Assert.Equal([3, null], Read("a;\"x;y\nz\";\"nota 1\nnota 2\"\nd;e;f").Select(record => record.UnpairedQuoteEnd));

    [Fact]
    public void Read_ASeparatorOfTwoUtf16UnitsInAQuotedCell_IsASignOnlyWhenWhole()
    {
        // 😁 starts with the same UTF-16 unit as 😀.
        Assert.Equal(1, Assert.Single(Read("a😀\"x😀y\"z😀c", Reading("😀"))).UnpairedQuoteEnd);
        Assert.Null(Assert.Single(Read("a😀\"x😁y\"z😀c", Reading("😀"))).UnpairedQuoteEnd);
    }

    // SC-012: files made at random, always the same ones

    private static readonly string[] Descriptions = ["PAO", "CAFE", "\"BAR A", "TV 50\"", "\"AMAZON\" MKT", "A \"B\" C", "\"X\"", "\"", "TV 50\" SALA", "\"\"OI"];

    [Theory]
    [InlineData("raw", ";")]
    [InlineData("quoted description", ";")]
    [InlineData("all quoted", ";")]
    [InlineData("all quoted", ",")]
    public void Read_FilesWithStrayQuotes_NeverGiveTheDataOfAnotherLineNorLoseALineInSilence(string style, string separator)
    {
        var random = new Random(11);
        var reading = Reading(separator, columns: 5);
        var lineReader = new ImportLineReader(reading);
        var marked = 0;

        for (var file = 0; file < 3000; file++)
        {
            var (text, transactions) = BuildFileWithStrayQuotes(random, style, separator);
            List<ImportRecord> records;

            try
            {
                records = Read(text, reading);
            }
            catch (AppException)
            {
                // A quote never closed: the whole file is refused.
                continue;
            }

            var accounted = new HashSet<int>();
            foreach (var record in records)
            {
                var line = lineReader.Read(record);
                if (line.IsValid)
                    Assert.True(transactions.TryGetValue(line.LineNumber, out var own) && own == (line.Date!.Value, line.Value!.Amount), $"Line {line.LineNumber} of:\n{text}");

                marked += record.UnpairedQuoteEnd is null ? 0 : 1;
                accounted.UnionWith(Enumerable.Range(record.LineNumber, (record.UnpairedQuoteEnd ?? record.LineNumber) - record.LineNumber + 1));
            }

            Assert.True(transactions.Keys.All(accounted.Contains), $"A transaction is gone from:\n{text}");
        }

        output.WriteLine($"{style} {separator}: {marked} records with quotes without a pair");
        Assert.True(marked > 0);
    }

    /// <summary>Date, description, value, balance and note: the text, and the date and the value of the transaction that starts at each line.</summary>
    private static (string Text, Dictionary<int, (DateOnly Date, decimal Value)> Transactions) BuildFileWithStrayQuotes(Random random, string style, string separator)
    {
        var allQuoted = style == "all quoted";
        var transactions = new Dictionary<int, (DateOnly, decimal)>();
        var text = new StringBuilder();
        var line = 1;
        var count = random.Next(2, 7);

        for (var i = 1; i <= count; i++)
        {
            var description = Descriptions[random.Next(4) == 0 ? random.Next(Descriptions.Length) : random.Next(2)];
            string[] cells = [$"{i:00}/11/2026", description, $"-{i},00", $"{100 + i},00"];
            if (allQuoted)
                cells = cells.Select(cell => $"\"{cell}\"").ToArray();
            else if (style == "quoted description")
                cells[1] = $"\"{description}\"";

            var note = random.Next(6) switch
            {
                0 => "\"nota 1\nnota 2\"",
                1 => allQuoted ? "\"\"OBS\"" : "\"OBS",
                _ => allQuoted ? "\"\"" : ""
            };

            transactions[line] = (new DateOnly(2026, 11, i), -i);
            line += note.Contains('\n') ? 2 : 1;
            text.Append(string.Join(separator, [.. cells, note])).Append('\n');
        }

        return (text.ToString(), transactions);
    }

    // The files of SC-005

    public static TheoryData<string, bool> Sc005Files => new()
    {
        { "utf8", false }, { "utf8", true },
        { "utf8-bom", false }, { "utf8-bom", true },
        { "windows-1252", false }, { "windows-1252", true },
    };

    [Theory]
    [MemberData(nameof(Sc005Files))]
    public void Read_TheFilesOfSc005_GiveTheExpectedLines(string encoding, bool withHeader)
    {
        var text = (withHeader ? "Data;Histórico;Valor\r\n" : "")
            + "05/11/2026;PADARIA SÃO JOÃO;-42,90\r\n"
            + "06/11/2026;AÇÚCAR & CAFÉ;1.234,56\r\n"
            + "31/02/2026;INVÁLIDA;1,00\r\n"
            + "\r\n"
            + "04/11/2026;SALDO ANTERIOR;1.500,00\r\n"
            + "07/11/2026;ZERADA;0,00\r\n"
            + "08/11/2026;LINHA A MAIS;1,00;9\r\n";
        var bytes = encoding switch
        {
            "utf8" => Encoding.UTF8.GetBytes(text),
            "utf8-bom" => Concat([0xEF, 0xBB, 0xBF], Encoding.UTF8.GetBytes(text)),
            _ => Encoding.Latin1.GetBytes(text),
        };
        var reading = Reading(header: withHeader);
        var offset = withHeader ? 1 : 0;

        var records = _reader.Read(bytes, reading).ToList();

        if (withHeader)
        {
            Assert.Equal("1:Data|Histórico|Valor", Describe(records[0]));
            records.RemoveAt(0);
        }

        var lineReader = new ImportLineReader(reading);
        var lines = records.Select(lineReader.Read).ToList();

        Assert.Equal(
            [1 + offset, 2 + offset, 3 + offset, 5 + offset, 6 + offset, 7 + offset],
            lines.Select(line => line.LineNumber));

        Assert.True(lines[0].IsValid);
        Assert.Equal(new DateOnly(2026, 11, 5), lines[0].Date);
        Assert.Equal("PADARIA SÃO JOÃO", lines[0].Description);
        Assert.Equal(-42.90m, lines[0].Value?.Amount);
        Assert.False(lines[0].LooksLikeBalance);

        Assert.True(lines[1].IsValid);
        Assert.Equal(new DateOnly(2026, 11, 6), lines[1].Date);
        Assert.Equal("AÇÚCAR & CAFÉ", lines[1].Description);
        Assert.Equal(1234.56m, lines[1].Value?.Amount);

        Assert.Equal("Data inválida.", lines[2].Error);

        Assert.True(lines[3].IsValid);
        Assert.Equal("SALDO ANTERIOR", lines[3].Description);
        Assert.Equal(1500.00m, lines[3].Value?.Amount);
        Assert.True(lines[3].LooksLikeBalance);

        Assert.Equal("O valor da transação não pode ser zero.", lines[4].Error);
        Assert.Equal("Linha com colunas a mais.", lines[5].Error);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("\"\r\n\"")]
    [InlineData("\"\n \n\"")]
    public void Read_BlankDescriptionCell_GivesAnInvalidLine(string cell)
    {
        var records = Read($"05/11/2026;{cell};-42,90");

        var line = new ImportLineReader(Reading()).Read(Assert.Single(records));

        Assert.Equal("A descrição da transação é obrigatória.", line.Error);
        Assert.Null(line.Description);
    }

    // SC-008

    public static TheoryData<string> WorstFiles => new() { "one-line", "many-columns", "blank-lf", "blank-crlf", "blank-with-spaces", "quoted-line-breaks" };

    [Theory]
    [MemberData(nameof(WorstFiles))]
    public void Read_TheWorstFilesOf5Mb_AllocateAtMost10TimesTheirSize(string kind)
    {
        var (bytes, expectedRecords) = BuildWorstFile(kind);
        var warmUp = _reader.Read("a;\"b\";c"u8.ToArray(), Reading()).Count();
        Assert.True(warmUp >= 0);

        var before = GC.GetAllocatedBytesForCurrentThread();
        var count = _reader.Read(bytes, Reading()).Count();
        var allocated = GC.GetAllocatedBytesForCurrentThread() - before;

        output.WriteLine($"{kind}: {allocated:N0} bytes allocated for {bytes.Length:N0} bytes ({(double)allocated / bytes.Length:F2}x), {count} records");
        Assert.Equal(expectedRecords, count);
        Assert.True(allocated <= 10 * FileSize, $"{kind} allocated {allocated:N0} bytes.");
    }

    private static (byte[] Bytes, int Records) BuildWorstFile(string kind)
    {
        var bytes = new byte[FileSize];

        switch (kind)
        {
            case "one-line":
                Array.Fill(bytes, (byte)'a');
                return (bytes, 1);
            case "many-columns":
                for (var i = 0; i < bytes.Length; i += 2)
                {
                    bytes[i] = (byte)'a';
                    bytes[i + 1] = (byte)';';
                }
                return (bytes, 1);
            case "quoted-line-breaks":
                Array.Fill(bytes, (byte)'\n');
                bytes[0] = bytes[^1] = (byte)'"';
                bytes[^2] = (byte)';';
                return (bytes, 1);
            case "blank-lf":
                Array.Fill(bytes, (byte)'\n');
                return (bytes, 0);
            case "blank-crlf":
                for (var i = 0; i < bytes.Length; i += 2)
                {
                    bytes[i] = (byte)'\r';
                    bytes[i + 1] = (byte)'\n';
                }
                return (bytes, 0);
            default:
                for (var i = 0; i < bytes.Length; i += 2)
                {
                    bytes[i] = (byte)' ';
                    bytes[i + 1] = (byte)'\n';
                }
                return (bytes, 0);
        }
    }
}
