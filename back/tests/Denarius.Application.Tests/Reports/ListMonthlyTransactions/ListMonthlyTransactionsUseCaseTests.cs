using Denarius.Application.Reports;
using Denarius.Application.Reports.ListMonthlyTransactions;
using Denarius.Application.Shared;
using Denarius.Application.Transactions;
using NSubstitute;

namespace Denarius.Application.Tests.Reports.ListMonthlyTransactions;

public class ListMonthlyTransactionsUseCaseTests
{
    private static readonly YearMonth September = new(2026, 9);

    private readonly IReportQueries _reportQueries = Substitute.For<IReportQueries>();
    private readonly TimeProvider _timeProvider = Substitute.For<TimeProvider>();
    private readonly IListMonthlyTransactionsUseCase _useCase;

    public ListMonthlyTransactionsUseCaseTests()
    {
        _useCase = new ListMonthlyTransactionsUseCase(_reportQueries, _timeProvider);
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 10, 3, 15, 0, 0, TimeSpan.Zero));
        _reportQueries.ListTransactionsAsync(Arg.Any<DateOnly>(), Arg.Any<DateOnly>()).Returns([]);
    }

    private static ReportTransaction InMercado(string description, int day, decimal value) =>
        new(Guid.NewGuid(), new DateOnly(2026, 9, day), description, value, "Mercado", "#43A047");

    private static ReportTransaction InSalario(string description, int day, decimal value) =>
        new(Guid.NewGuid(), new DateOnly(2026, 9, day), description, value, "Salário", "#1E88E5");

    private void Transactions(params ReportTransaction[] transactions) =>
        _reportQueries.ListTransactionsAsync(new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 30)).Returns(transactions);

    [Fact]
    public async Task Execute_MapsEachTransactionWithItsCategoryNameTypeAndAmount()
    {
        var salario = InSalario("Salário", 5, 8000m);
        var feira = InMercado("Feira", 3, -50m);
        Transactions(salario, feira);

        var output = await _useCase.Execute(new ListMonthlyTransactionsInput { Month = September });

        Assert.Equal(
            [
                new ListMonthlyTransactionsItemOutput(salario),
                new ListMonthlyTransactionsItemOutput(feira)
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

    /// <summary>The query already orders them: newest date first and, on the same date, the one recorded last.</summary>
    [Fact]
    public async Task Execute_KeepsTheOrderOfTheQuery()
    {
        Transactions(InMercado("Recente", 28, -10m), InMercado("Lançada por último", 10, -10m), InMercado("Lançada primeiro", 10, -10m), InMercado("Antiga", 1, -10m));

        var output = await _useCase.Execute(new ListMonthlyTransactionsInput { Month = September });

        Assert.Equal(["Recente", "Lançada por último", "Lançada primeiro", "Antiga"], output.Select(o => o.Description));
    }

    [Fact]
    public async Task Execute_TransactionsOfTheSameCategory_ShareItsColor()
    {
        Transactions(InSalario("Salário", 5, 8000m), InMercado("Padaria", 4, -10m), InMercado("Feira", 3, -50m));

        var output = await _useCase.Execute(new ListMonthlyTransactionsInput { Month = September });

        Assert.Equal(["#1E88E5", "#43A047", "#43A047"], output.Select(o => o.Color));
    }

    [Fact]
    public async Task Execute_ManyTransactions_ReturnsEveryOne()
    {
        Transactions(Enumerable.Range(1, 30).Select(day => InMercado($"Dia {day}", day, -day)).ToArray());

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

        await _reportQueries.Received(1).ListTransactionsAsync(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31));
    }

    [Fact]
    public async Task Execute_LastMonthOfTheCalendar_ReadsUpToItsLastDay()
    {
        await _useCase.Execute(new ListMonthlyTransactionsInput { Month = new YearMonth(9999, 12) });

        await _reportQueries.Received(1).ListTransactionsAsync(new DateOnly(9999, 12, 1), new DateOnly(9999, 12, 31));
    }

    [Fact]
    public async Task Execute_WithoutMonth_ReadsTheCurrentMonthInSaoPaulo()
    {
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 10, 1, 2, 0, 0, TimeSpan.Zero));

        await _useCase.Execute(new ListMonthlyTransactionsInput());

        await _reportQueries.Received(1).ListTransactionsAsync(new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 30));
    }
}
