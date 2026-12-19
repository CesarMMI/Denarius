using Denarius.Application.Exceptions;
using Denarius.Application.IO.Transactions;
using Denarius.Application.UseCases.Transactions.CheckBatch;
using Denarius.Domain.Entities;
using Denarius.Domain.Repositories;
using NSubstitute;

namespace Denarius.Application.Tests.UseCases.Transactions.CheckBatch;

public class CheckTransactionBatchUseCaseTests
{
    private static readonly DateTime Day = new(2026, 11, 5, 0, 0, 0, DateTimeKind.Utc);

    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly ICheckTransactionBatchUseCase _useCase;

    private readonly Guid _account = Guid.NewGuid();
    private readonly Guid _category = Guid.NewGuid();
    private readonly List<Transaction> _registered = [];
    private readonly List<(IReadOnlyCollection<Guid> Accounts, DateOnly From, DateOnly To, IReadOnlyCollection<decimal> Values)> _asked = [];
    private int _created;

    public CheckTransactionBatchUseCaseTests()
    {
        // Answers like the database: the registered transactions within the filters, from the first registered to the last.
        _transactionRepository
            .ListForDuplicateCheckAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<DateOnly>(), Arg.Any<DateOnly>(), Arg.Any<IReadOnlyCollection<decimal>>())
            .Returns(call =>
            {
                var (accounts, from, to, values) = (call.ArgAt<IReadOnlyCollection<Guid>>(0), call.ArgAt<DateOnly>(1), call.ArgAt<DateOnly>(2), call.ArgAt<IReadOnlyCollection<decimal>>(3));
                _asked.Add((accounts, from, to, values));
                IReadOnlyList<Transaction> found = _registered
                    .Where(t => accounts.Contains(t.AccountId) && values.Contains(t.Value))
                    .Where(t => DateOnly.FromDateTime(t.Date) >= from && DateOnly.FromDateTime(t.Date) <= to)
                    .OrderBy(t => t.CreatedAt).ThenBy(t => t.Id.ToString(), StringComparer.Ordinal)
                    .ToList();
                return Task.FromResult(found);
            });
        _useCase = new CheckTransactionBatchUseCase(_transactionRepository);
    }

    /// <summary>A transaction registered after the ones before it.</summary>
    private Transaction Register(string? description, DateTime date, decimal value, Guid? account = null)
    {
        var transaction = new Transaction(description, date, value, _category, account ?? _account, new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMinutes(_created++));
        _registered.Add(transaction);
        return transaction;
    }

    private CheckTransactionBatchItemInput Item(DateTimeOffset? date = null, decimal? value = -42.90m, Guid? account = null) =>
        new(account ?? _account, date ?? Day, value);

    private static CheckTransactionBatchInput Batch(params CheckTransactionBatchItemInput?[] items) => new(items);

    private async Task<List<(int Index, Guid TransactionId, string? Description)>> DuplicatesAsync(CheckTransactionBatchInput input) =>
        (await _useCase.Execute(input)).Duplicates.Select(d => (d.Index, d.TransactionId, d.Description)).ToList();

    [Fact]
    public async Task Execute_ItemWithTheSameAccountDayAndValue_PointsItOutWithTheRegisteredTransaction()
    {
        var registered = Register("FARMACIA SAO JOAO", Day, -42.90m);

        var duplicates = await DuplicatesAsync(Batch(Item(Day.AddHours(15)), Item(value: -10m)));

        Assert.Equal([(0, registered.Id, "FARMACIA SAO JOAO")], duplicates);
    }

    [Fact]
    public async Task Execute_TwoEqualItemsAndOneRegistered_PointsOutOnlyTheFirst()
    {
        var registered = Register("Café", Day, -5m);

        var duplicates = await DuplicatesAsync(Batch(Item(value: -5m), Item(value: -5m)));

        Assert.Equal([(0, registered.Id, "Café")], duplicates);
    }

    [Fact]
    public async Task Execute_EqualItemsAndEqualRegistered_PairsThemInTheBatchAndRegistrationOrder()
    {
        var first = Register("primeiro café", Day, -5m);
        Register("outro", Day, -7m);
        var second = Register(null, Day, -5m);

        var duplicates = await DuplicatesAsync(Batch(Item(value: -5m), Item(value: -7m), Item(value: -5m), Item(value: -5m)));

        Assert.Equal([(0, first.Id, "primeiro café"), (1, _registered[1].Id, "outro"), (2, second.Id, null)], duplicates);
    }

    [Fact]
    public async Task Execute_OtherAccountDayValueOrSign_IsNotPointedOut()
    {
        Register("Farmácia", Day, -42.90m);

        var duplicates = await DuplicatesAsync(Batch(
            Item(account: Guid.NewGuid()),
            Item(Day.AddDays(-1)),
            Item(Day.AddDays(1)),
            Item(value: -42.91m),
            Item(value: 42.90m)));

        Assert.Empty(duplicates);
    }

    [Fact]
    public async Task Execute_UnknownAccountOrAValueNoTransactionCanHave_IsNotPointedOutNorAnError()
    {
        Register("Farmácia", Day, 5m);

        var duplicates = await DuplicatesAsync(Batch(
            Item(value: 5m, account: Guid.NewGuid()),
            Item(value: 0m),
            Item(value: 5.001m),
            Item(value: 99_999_999_999_999.99m)));

        Assert.Empty(duplicates);
    }

    [Theory]
    [InlineData(DateTimeKind.Utc)]
    [InlineData(DateTimeKind.Local)]
    [InlineData(DateTimeKind.Unspecified)]
    public async Task Execute_ComparesTheCalendarDayWhateverTheTimeAndKind(DateTimeKind kind)
    {
        var registered = Register("Mercado", Day.AddHours(10), -42.90m);

        var duplicates = await DuplicatesAsync(Batch(Item(new DateTime(2026, 11, 5, 23, 59, 59, kind))));

        Assert.Equal([(0, registered.Id, "Mercado")], duplicates);
    }

    [Theory]
    [InlineData(3)]
    [InlineData(-3)]
    public async Task Execute_DateWithOffset_ComparesTheDayAsWritten(int offsetHours)
    {
        var registered = Register("Mercado", Day, -42.90m);
        var written = new DateTimeOffset(Day.Year, Day.Month, Day.Day, offsetHours > 0 ? 0 : 23, 0, 0, TimeSpan.FromHours(offsetHours));

        var duplicates = await DuplicatesAsync(Batch(new CheckTransactionBatchItemInput(_account, written, -42.90m)));

        Assert.Equal([(0, registered.Id, "Mercado")], duplicates);
    }

    [Fact]
    public async Task Execute_AsksTheRepositoryOnceForTheDistinctAccountsAndValuesAndTheDaysOfTheBatch()
    {
        var other = Guid.NewGuid();

        await _useCase.Execute(Batch(
            Item(new DateTime(2026, 11, 20, 8, 0, 0, DateTimeKind.Utc), -1m),
            Item(new DateTime(2026, 11, 3, 23, 0, 0, DateTimeKind.Utc), -1m, other),
            Item(Day, 2m)));

        var asked = Assert.Single(_asked);
        Assert.Equal(new HashSet<Guid> { _account, other }, asked.Accounts.ToHashSet());
        Assert.Equal(2, asked.Accounts.Count);
        Assert.Equal(new DateOnly(2026, 11, 3), asked.From);
        Assert.Equal(new DateOnly(2026, 11, 20), asked.To);
        Assert.Equal(new HashSet<decimal> { -1m, 2m }, asked.Values.ToHashSet());
        Assert.Equal(2, asked.Values.Count);
    }

    [Fact]
    public async Task Execute_OnTheLastRepresentableDay_DoesNotFail()
    {
        var duplicates = await DuplicatesAsync(Batch(Item(DateTimeOffset.MaxValue)));

        Assert.Empty(duplicates);
        Assert.Equal(DateOnly.MaxValue, Assert.Single(_asked).To);
    }

    [Fact]
    public async Task Execute_NullItemsOrMissingFields_ThrowsWithEachItemAndDoesNotLookForDuplicates()
    {
        var input = Batch(
            Item(),
            null,
            new CheckTransactionBatchItemInput(null, Day, -1m),
            new CheckTransactionBatchItemInput(Guid.Empty, Day, -1m),
            new CheckTransactionBatchItemInput(_account, null, -1m),
            new CheckTransactionBatchItemInput(_account, default(DateTimeOffset), -1m),
            new CheckTransactionBatchItemInput(_account, Day, null),
            new CheckTransactionBatchItemInput(null, null, null));

        var exception = await Assert.ThrowsAsync<BatchValidationException>(() => _useCase.Execute(input));

        Assert.Equal(new Dictionary<string, string[]>
        {
            ["items[1]"] = ["O item do lote é obrigatório."],
            ["items[2]"] = ["A conta da transação é obrigatória."],
            ["items[3]"] = ["A conta da transação é obrigatória."],
            ["items[4]"] = ["A data da transação é obrigatória."],
            ["items[5]"] = ["A data da transação é obrigatória."],
            ["items[6]"] = ["O valor da transação é obrigatório."],
            ["items[7]"] = ["A conta da transação é obrigatória.", "A data da transação é obrigatória.", "O valor da transação é obrigatório."]
        }, exception.Errors);
        Assert.Empty(_asked);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(TransactionBatch.MaxItems + 1)]
    public async Task Execute_EmptyOrOverTheLimit_ThrowsAppException(int count)
    {
        var input = new CheckTransactionBatchInput(Enumerable.Range(0, count).Select(_ => (CheckTransactionBatchItemInput?)Item()).ToList());

        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(input));

        Assert.Equal("O lote deve ter de 1 a 2.000 transações.", exception.Message);
        Assert.Empty(_asked);
    }

    [Fact]
    public async Task Execute_WithoutItems_ThrowsAppException()
    {
        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new CheckTransactionBatchInput(null)));

        Assert.Equal("O lote deve ter de 1 a 2.000 transações.", exception.Message);
    }

    [Fact]
    public async Task Execute_TheMaximumNumberOfItems_IsChecked()
    {
        Register("Café", Day, -42.90m);
        var input = new CheckTransactionBatchInput(Enumerable.Range(0, TransactionBatch.MaxItems).Select(_ => (CheckTransactionBatchItemInput?)Item()).ToList());

        var duplicates = await DuplicatesAsync(input);

        Assert.Equal(0, Assert.Single(duplicates).Index);
    }
}
