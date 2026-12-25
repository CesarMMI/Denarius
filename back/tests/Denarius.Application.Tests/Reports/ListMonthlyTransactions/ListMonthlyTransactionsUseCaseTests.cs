using Denarius.Application.Reports.ListMonthlyTransactions;
using Denarius.Application.Shared;
using Denarius.Application.Transactions;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using NSubstitute;

namespace Denarius.Application.Tests.Reports.ListMonthlyTransactions;

public class ListMonthlyTransactionsUseCaseTests
{
    private static readonly YearMonth September = new(2026, 9);
    private static readonly Category Mercado = new(new Name("Mercado"), new Color("#43A047"));
    private static readonly Category Salario = new(new Name("Salário"), new Color("#1E88E5"));

    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly TimeProvider _timeProvider = Substitute.For<TimeProvider>();
    private readonly IListMonthlyTransactionsUseCase _useCase;

    public ListMonthlyTransactionsUseCaseTests()
    {
        _useCase = new ListMonthlyTransactionsUseCase(_transactionRepository, _timeProvider);
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 10, 3, 15, 0, 0, TimeSpan.Zero));
        _transactionRepository.GetWithCategoryAsync(Arg.Any<DateOnly>(), Arg.Any<DateOnly>()).Returns([]);
    }

    private void Transactions(params (Transaction Transaction, Category Category)[] transactions) =>
        _transactionRepository.GetWithCategoryAsync(new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 30)).Returns(transactions);

    [Fact]
    public async Task Execute_MapsEachTransactionWithItsCategoryNameTypeAndAmount()
    {
        var salario = new Transaction(new Description("Salário"), new DateOnly(2026, 9, 5), new Money(8000m), Guid.NewGuid(), Guid.NewGuid());
        var feira = new Transaction(new Description("Feira"), new DateOnly(2026, 9, 3), new Money(-50m), Guid.NewGuid(), Guid.NewGuid());
        Transactions((feira, Mercado), (salario, Salario));

        var output = await _useCase.Execute(new ListMonthlyTransactionsInput { Month = September });

        Assert.Equal(
            [
                new ListMonthlyTransactionsItemOutput(salario, Salario),
                new ListMonthlyTransactionsItemOutput(feira, Mercado)
            ],
            output);
        var expense = output.Last();
        Assert.Equal(feira.Id, expense.Id);
        Assert.Equal(new DateOnly(2026, 9, 3), expense.Date);
        Assert.Equal("Feira", expense.Description);
        Assert.Equal("Mercado", expense.CategoryName);
        Assert.Equal("#43A047", expense.Color);
        Assert.Equal("#1E88E5", output.First().Color);
        Assert.Equal(TransactionType.Out, expense.Type);
        Assert.Equal(50m, expense.Amount);
        Assert.Equal(TransactionType.In, output.First().Type);
        Assert.Equal(8000m, output.First().Amount);
    }

    [Fact]
    public async Task Execute_OrdersByDateDescendingThenByTheMostRecentlyRecorded()
    {
        var categoryId = Guid.NewGuid();
        var first = new Transaction(new Description("Lançada primeiro"), new DateOnly(2026, 9, 10), new Money(-10m), categoryId, Guid.NewGuid()) { CreatedAt = new DateTime(2026, 9, 10, 9, 0, 0) };
        var last = new Transaction(new Description("Lançada por último"), new DateOnly(2026, 9, 10), new Money(-10m), categoryId, Guid.NewGuid()) { CreatedAt = new DateTime(2026, 9, 10, 18, 0, 0) };
        var older = new Transaction(new Description("Antiga"), new DateOnly(2026, 9, 1), new Money(-10m), categoryId, Guid.NewGuid()) { CreatedAt = new DateTime(2026, 9, 20) };
        var newer = new Transaction(new Description("Recente"), new DateOnly(2026, 9, 28), new Money(-10m), categoryId, Guid.NewGuid()) { CreatedAt = new DateTime(2026, 9, 1) };
        Transactions((older, Mercado), (first, Mercado), (newer, Mercado), (last, Mercado));

        var output = await _useCase.Execute(new ListMonthlyTransactionsInput { Month = September });

        Assert.Equal(["Recente", "Lançada por último", "Lançada primeiro", "Antiga"], output.Select(o => o.Description));
    }

    [Fact]
    public async Task Execute_TransactionsOfTheSameCategory_ShareItsColor()
    {
        var categoryId = Guid.NewGuid();
        Transactions(
            (new Transaction(new Description("Feira"), new DateOnly(2026, 9, 3), new Money(-50m), categoryId, Guid.NewGuid()), Mercado),
            (new Transaction(new Description("Padaria"), new DateOnly(2026, 9, 4), new Money(-10m), categoryId, Guid.NewGuid()), Mercado),
            (new Transaction(new Description("Salário"), new DateOnly(2026, 9, 5), new Money(8000m), categoryId, Guid.NewGuid()), Salario));

        var output = await _useCase.Execute(new ListMonthlyTransactionsInput { Month = September });

        Assert.Equal(["#1E88E5", "#43A047", "#43A047"], output.Select(o => o.Color));
    }

    [Fact]
    public async Task Execute_ManyTransactions_ReturnsEveryOne()
    {
        var categoryId = Guid.NewGuid();
        Transactions(Enumerable.Range(1, 30)
            .Select(day => (new Transaction(new Description($"Dia {day}"), new DateOnly(2026, 9, day), new Money(-day), categoryId, Guid.NewGuid()), Mercado))
            .ToArray());

        var output = await _useCase.Execute(new ListMonthlyTransactionsInput { Month = September });

        Assert.Equal(30, output.Count());
    }

    [Fact]
    public async Task Execute_MonthWithoutTransactions_ReturnsAnEmptyList()
    {
        var output = await _useCase.Execute(new ListMonthlyTransactionsInput { Month = September });

        Assert.Empty(output);
    }

    [Fact]
    public async Task Execute_December_ReadsUpToItsLastDay()
    {
        await _useCase.Execute(new ListMonthlyTransactionsInput { Month = new YearMonth(2026, 12) });

        await _transactionRepository.Received(1).GetWithCategoryAsync(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31));
    }

    [Fact]
    public async Task Execute_LastMonthOfTheCalendar_ReadsUpToItsLastDay()
    {
        await _useCase.Execute(new ListMonthlyTransactionsInput { Month = new YearMonth(9999, 12) });

        await _transactionRepository.Received(1).GetWithCategoryAsync(new DateOnly(9999, 12, 1), new DateOnly(9999, 12, 31));
    }

    [Fact]
    public async Task Execute_WithoutMonth_ReadsTheCurrentMonthInSaoPaulo()
    {
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 10, 1, 2, 0, 0, TimeSpan.Zero));

        await _useCase.Execute(new ListMonthlyTransactionsInput());

        await _transactionRepository.Received(1).GetWithCategoryAsync(new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 30));
    }
}
