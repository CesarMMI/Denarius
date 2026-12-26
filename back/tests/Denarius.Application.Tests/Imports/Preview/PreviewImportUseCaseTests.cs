using Denarius.Application.Imports;
using Denarius.Application.Imports.Preview;
using Denarius.Application.Shared;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using NSubstitute;
using ImportDateFormat = Denarius.Application.Imports.ImportDateFormat;
using ImportFieldDestination = Denarius.Application.Imports.ImportFieldDestination;
using ImportFormat = Denarius.Application.Imports.ImportFormat;
using ImportValueFormat = Denarius.Application.Imports.ImportValueFormat;

namespace Denarius.Application.Tests.Imports.Preview;

public class PreviewImportUseCaseTests
{
    private static readonly DateOnly Day = new(2026, 11, 5);

    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly FakeReader _reader = new();
    private readonly IPreviewImportUseCase _useCase;

    private readonly Guid _account = Guid.NewGuid();
    private readonly Guid _category = Guid.NewGuid();
    private readonly List<Transaction> _registered = [];

    public PreviewImportUseCaseTests()
    {
        _transactionRepository
            .ListForDuplicateCheckAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<DateOnly>(), Arg.Any<DateOnly>(), Arg.Any<IReadOnlyCollection<decimal>>())
            .Returns(call =>
            {
                var (accounts, from, to, values) = (call.ArgAt<IReadOnlyCollection<Guid>>(0), call.ArgAt<DateOnly>(1), call.ArgAt<DateOnly>(2), call.ArgAt<IReadOnlyCollection<decimal>>(3));
                IReadOnlyList<Transaction> found = _registered
                    .Where(t => accounts.Contains(t.AccountId) && values.Contains(t.Value.Amount))
                    .Where(t => t.Date >= from && t.Date <= to)
                    .ToList();
                return Task.FromResult(found);
            });
        _useCase = new PreviewImportUseCase(_reader, new TransactionDuplicateMatcher(_transactionRepository));
    }

    /// <summary>Date in column 1 (dd/MM/yyyy), description in column 2 and value in column 3 (1.234,56), separated by ";".</summary>
    private static ImportReadingInput Reading(bool hasHeader = false, bool invertSign = false) => new(
        ImportFormat.DelimitedText,
        new DelimitedTextOptionsInput(";", 3),
        0, hasHeader, invertSign,
        [
            new ImportLayoutFieldInput(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear),
            new ImportLayoutFieldInput(2, ImportFieldDestination.Description),
            new ImportLayoutFieldInput(3, ImportFieldDestination.Value, ValueFormat: ImportValueFormat.CommaDecimal)
        ]);

    private static ImportRecord Record(int line, string date = "05/11/2026", string description = "FARMACIA", string value = "-42,90")
        => new(line, [date, description, value]);

    private static MemoryStream File(int length = 10) => new(new byte[length]);

    private Task<PreviewImportOutput> Execute(Stream? file = null, ImportReadingInput? reading = null, Guid? account = null)
        => _useCase.Execute(new PreviewImportInput(file ?? File(), reading ?? Reading(), account));

    private Transaction Register(string? description, DateOnly date, decimal value, Guid? account = null)
    {
        var transaction = new Transaction(new Description(description), date, new Money(value), _category, account ?? _account, new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc));
        _registered.Add(transaction);
        return transaction;
    }

    [Fact]
    public async Task Execute_ValidFile_GivesTheFileAndTheMappedDefinitionToTheReader()
    {
        _reader.Records = [Record(1), Record(2)];
        var content = new byte[] { 1, 2, 3, 4 };

        await Execute(new MemoryStream(content), Reading(hasHeader: true));

        Assert.Equal(content, _reader.Content);
        var reading = Assert.IsType<DelimitedTextReading>(_reader.ReadingGiven);
        Assert.Equal(";", reading.Separator);
        Assert.Equal(3, reading.ColumnCount);
        Assert.True(reading.HasHeader);
    }

    [Fact]
    public async Task Execute_ValidAndInvalidLines_ReturnsThemInTheFileOrderWithTheirNumbers()
    {
        _reader.Records = [Record(1), Record(3, date: "31/02/2026"), Record(4, description: "SALDO ANTERIOR", value: "10,00"), Record(7, value: "1.234,56")];

        var output = await Execute();

        Assert.Equal([1, 3, 4, 7], output.Lines.Select(l => l.Line));

        var valid = output.Lines[0];
        Assert.Equal(new DateOnly(2026, 11, 5), valid.Date);
        Assert.Equal("FARMACIA", valid.Description);
        Assert.Equal(-42.90m, valid.Value);
        Assert.Null(valid.Error);
        Assert.False(valid.LooksLikeBalance);
        Assert.Null(valid.DuplicateOf);

        var invalid = output.Lines[1];
        Assert.Equal("Data inválida.", invalid.Error);
        Assert.Null(invalid.Date);
        Assert.Null(invalid.Description);
        Assert.Null(invalid.Value);
        Assert.False(invalid.LooksLikeBalance);
        Assert.Null(invalid.DuplicateOf);

        Assert.True(output.Lines[2].LooksLikeBalance);
        Assert.Equal(1234.56m, output.Lines[3].Value);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("\r\n")]
    public async Task Execute_BlankDescriptionCell_ReturnsTheLineAsInvalidByTheDescriptionRule(string description)
    {
        _reader.Records = [Record(1, description: description), Record(2)];

        var output = await Execute();

        var invalid = output.Lines[0];
        Assert.Equal("A descrição da transação é obrigatória.", invalid.Error);
        Assert.Null(invalid.Date);
        Assert.Null(invalid.Description);
        Assert.Null(invalid.Value);
        Assert.Null(invalid.DuplicateOf);
        Assert.Null(output.Lines[1].Error);
    }

    [Fact]
    public async Task Execute_InvertSign_InvertsTheValues()
    {
        _reader.Records = [Record(1)];

        var output = await Execute(reading: Reading(invertSign: true));

        Assert.Equal(42.90m, output.Lines[0].Value);
    }

    [Fact]
    public async Task Execute_WithHeader_DoesNotReadTheFirstRecordAsData()
    {
        _reader.Records = [new ImportRecord(2, ["Data", "Descrição", "Valor"]), Record(3), Record(5)];

        var output = await Execute(reading: Reading(hasHeader: true));

        Assert.Equal([3, 5], output.Lines.Select(l => l.Line));
        Assert.All(output.Lines, l => Assert.Null(l.Error));
    }

    [Fact]
    public async Task Execute_HeaderWithQuotesWithoutAPair_ComesAsAnInvalidLineAndTheNextIsData()
    {
        _reader.Records = [new ImportRecord(1, ["Data", "Descrição;Valor", "-1,00"], UnpairedQuoteEnd: 3), Record(4)];

        var output = await Execute(reading: Reading(hasHeader: true));

        Assert.Equal([1, 4], output.Lines.Select(l => l.Line));
        Assert.Equal(["Aspas sem par juntaram as linhas 1 a 3.", null], output.Lines.Select(l => l.Error));
    }

    [Fact]
    public async Task Execute_OnlyAHeaderWithQuotesWithoutAPair_Accepts()
    {
        _reader.Records = [new ImportRecord(1, ["Data"], UnpairedQuoteEnd: 3)];

        var output = await Execute(reading: Reading(hasHeader: true));

        Assert.NotNull(Assert.Single(output.Lines).Error);
    }

    [Fact]
    public async Task Execute_HeaderWithQuotesWithoutAPair_CountsAsOneOfThe2000Lines()
    {
        var header = new ImportRecord(1, ["Data"], UnpairedQuoteEnd: 3);
        _reader.Records = [header, .. Enumerable.Range(4, 1999).Select(i => Record(i))];

        var output = await Execute(reading: Reading(hasHeader: true));

        Assert.Equal(2000, output.Lines.Count);

        _reader.Records = [header, .. Enumerable.Range(4, 2000).Select(i => Record(i))];

        var exception = await Assert.ThrowsAsync<AppException>(() => Execute(reading: Reading(hasHeader: true)));

        Assert.Equal("O arquivo tem mais de 2.000 transações.", exception.Message);
    }

    [Fact]
    public async Task Execute_WithoutHeader_ReadsTheFirstRecordAsData()
    {
        _reader.Records = [Record(2)];

        var output = await Execute();

        Assert.Equal([2], output.Lines.Select(l => l.Line));
    }

    [Fact]
    public async Task Execute_NoRecords_RefusesTheFile()
    {
        _reader.Records = [];

        var exception = await Assert.ThrowsAsync<AppException>(() => Execute());

        Assert.Equal("O arquivo não tem transações.", exception.Message);
    }

    [Fact]
    public async Task Execute_OnlyTheHeader_RefusesTheFile()
    {
        _reader.Records = [new ImportRecord(1, ["Data", "Descrição", "Valor"])];

        var exception = await Assert.ThrowsAsync<AppException>(() => Execute(reading: Reading(hasHeader: true)));

        Assert.Equal("O arquivo não tem transações.", exception.Message);
    }

    [Fact]
    public async Task Execute_2000DataLines_Accepts()
    {
        _reader.Records = Enumerable.Range(1, 2000).Select(i => Record(i)).ToList();

        var output = await Execute();

        Assert.Equal(2000, output.Lines.Count);
    }

    [Fact]
    public async Task Execute_2000DataLinesAfterTheHeader_Accepts()
    {
        _reader.Records = Enumerable.Range(1, 2001).Select(i => Record(i)).ToList();

        var output = await Execute(reading: Reading(hasHeader: true));

        Assert.Equal(2000, output.Lines.Count);
    }

    [Fact]
    public async Task Execute_2001DataLines_RefusesTheFileWithoutReadingTheRest()
    {
        _reader.Records = Enumerable.Range(1, 5000).Select(i => Record(i)).ToList();

        var exception = await Assert.ThrowsAsync<AppException>(() => Execute());

        Assert.Equal("O arquivo tem mais de 2.000 transações.", exception.Message);
        Assert.Equal(2001, _reader.Enumerated);
    }

    [Fact]
    public async Task Execute_FileOfExactly5MB_Accepts()
    {
        _reader.Records = [Record(1)];

        var output = await Execute(File(ImportFile.MaxBytes));

        Assert.Single(output.Lines);
        Assert.Equal(ImportFile.MaxBytes, _reader.Content!.Length);
    }

    [Fact]
    public async Task Execute_FileOver5MB_RefusesItReadingOnlyOneByteMoreAndNeverCallsTheReader()
    {
        var file = File(ImportFile.MaxBytes + 1000);

        var exception = await Assert.ThrowsAsync<AppException>(() => Execute(file));

        Assert.Equal("O arquivo passa de 5 MB.", exception.Message);
        Assert.Equal(ImportFile.MaxBytes + 1, file.Position);
        Assert.False(_reader.Called);
    }

    [Fact]
    public async Task Execute_InvalidDefinition_RefusesItWithoutReadingTheFile()
    {
        var file = File();
        var reading = Reading() with { SkippedLines = 101 };

        await Assert.ThrowsAsync<DomainException>(() => Execute(file, reading));

        Assert.Equal(0, file.Position);
        Assert.False(_reader.Called);
    }

    [Fact]
    public async Task Execute_MissingOptionsOfTheFormat_RefusesItWithoutReadingTheFile()
    {
        var file = File();
        var reading = Reading() with { DelimitedText = null };

        var exception = await Assert.ThrowsAsync<DomainException>(() => Execute(file, reading));

        Assert.Equal("As opções do texto delimitado são obrigatórias.", exception.Message);
        Assert.Equal(0, file.Position);
    }

    [Fact]
    public async Task Execute_FileNotLegible_PassesTheReaderMessageOn()
    {
        _reader.FailOnRead = new AppException("O arquivo não é um texto legível (linha 3).");

        var exception = await Assert.ThrowsAsync<AppException>(() => Execute());

        Assert.Equal("O arquivo não é um texto legível (linha 3).", exception.Message);
    }

    [Fact]
    public async Task Execute_QuoteNeverClosed_PassesTheReaderMessageOnWhileReading()
    {
        _reader.Records = [Record(1)];
        _reader.FailAfterRecords = new AppException("O arquivo tem aspas sem fechamento na linha 2.");

        var exception = await Assert.ThrowsAsync<AppException>(() => Execute());

        Assert.Equal("O arquivo tem aspas sem fechamento na linha 2.", exception.Message);
    }

    [Fact]
    public async Task Execute_WithAnAccount_PointsOutTheRegisteredTransactionOfTheValidLines()
    {
        var registered = Register("FARMACIA SAO JOAO", Day, -42.90m);
        _reader.Records = [Record(1), Record(2, value: "-10,00")];

        var output = await Execute(account: _account);

        Assert.Equal(new ImportPreviewDuplicateOutput(registered.Id, "FARMACIA SAO JOAO"), output.Lines[0].DuplicateOf);
        Assert.Null(output.Lines[1].DuplicateOf);
    }

    [Fact]
    public async Task Execute_TwoEqualLinesAndOneRegistered_PointsOutOnlyTheFirst()
    {
        var registered = Register("Café", Day, -42.90m);
        _reader.Records = [Record(1), Record(2)];

        var output = await Execute(account: _account);

        Assert.Equal(registered.Id, output.Lines[0].DuplicateOf!.TransactionId);
        Assert.Null(output.Lines[1].DuplicateOf);
    }

    [Fact]
    public async Task Execute_WithoutAnAccount_PointsOutNothingAndDoesNotQuery()
    {
        Register("FARMACIA", Day, -42.90m);
        _reader.Records = [Record(1)];

        var output = await Execute();

        Assert.Null(output.Lines[0].DuplicateOf);
        Assert.Empty(_transactionRepository.ReceivedCalls());
    }

    [Fact]
    public async Task Execute_AccountThatDoesNotExist_PointsOutNothingWithoutError()
    {
        Register("FARMACIA", Day, -42.90m);
        _reader.Records = [Record(1)];

        var output = await Execute(account: Guid.NewGuid());

        Assert.Null(output.Lines[0].DuplicateOf);
    }

    [Fact]
    public async Task Execute_InvalidAndBalanceLines_AreNotCheckedForDuplicates()
    {
        Register("SALDO ANTERIOR", Day, -42.90m);
        Register("FARMACIA", Day, -42.90m);
        _reader.Records = [Record(1, description: "SALDO ANTERIOR"), Record(2, date: "99/99/2026")];

        var output = await Execute(account: _account);

        Assert.True(output.Lines[0].LooksLikeBalance);
        Assert.All(output.Lines, l => Assert.Null(l.DuplicateOf));
        Assert.Empty(_transactionRepository.ReceivedCalls());
    }

    [Fact]
    public async Task Execute_LinesNotCheckedBeforeAnEqualOne_PointsOutTheDuplicateOnTheRightLine()
    {
        var registered = Register("FARMACIA", Day, -42.90m);
        _reader.Records = [Record(1, description: "SALDO ANTERIOR"), Record(2, date: "99/99/2026"), Record(3)];

        var output = await Execute(account: _account);

        Assert.Equal([null, null, registered.Id], output.Lines.Select(l => l.DuplicateOf?.TransactionId));
    }

    [Fact]
    public async Task Execute_Always_OnlyReadsTheRegisteredTransactions()
    {
        Register("FARMACIA", Day, -42.90m);
        _reader.Records = [Record(1)];

        await Execute(account: _account);

        Assert.All(_transactionRepository.ReceivedCalls(), call => Assert.Equal(nameof(ITransactionRepository.ListForDuplicateCheckAsync), call.GetMethodInfo().Name));
    }

    private sealed class FakeReader : IDelimitedTextReader
    {
        public IReadOnlyList<ImportRecord> Records { get; set; } = [];
        public Exception? FailOnRead { get; set; }
        public Exception? FailAfterRecords { get; set; }
        public bool Called { get; private set; }
        public byte[]? Content { get; private set; }
        public DelimitedTextReading? ReadingGiven { get; private set; }
        public int Enumerated { get; private set; }

        public IEnumerable<ImportRecord> Read(ReadOnlyMemory<byte> content, DelimitedTextReading reading)
        {
            Called = true;
            Content = content.ToArray();
            ReadingGiven = reading;
            if (FailOnRead is not null)
                throw FailOnRead;

            return Enumerate();
        }

        private IEnumerable<ImportRecord> Enumerate()
        {
            foreach (var record in Records)
            {
                Enumerated++;
                yield return record;
            }

            if (FailAfterRecords is not null)
                throw FailAfterRecords;
        }
    }
}
