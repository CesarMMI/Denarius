using Denarius.Application.Reports;
using Denarius.Application.Reports.GetIncomeVsExpense;
using Denarius.Application.Shared;
using NSubstitute;

namespace Denarius.Application.Tests.Reports.GetIncomeVsExpense;

public class GetIncomeVsExpenseUseCaseTests
{
    private readonly IReportQueries _reportQueries = Substitute.For<IReportQueries>();
    private readonly TimeProvider _timeProvider = Substitute.For<TimeProvider>();
    private readonly IGetIncomeVsExpenseUseCase _useCase;

    public GetIncomeVsExpenseUseCaseTests()
    {
        _useCase = new GetIncomeVsExpenseUseCase(_reportQueries, _timeProvider);
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 10, 3, 15, 0, 0, TimeSpan.Zero));
        _reportQueries.SumByMonthAsync(Arg.Any<DateOnly>(), Arg.Any<DateOnly>()).Returns([]);
    }

    [Fact]
    public async Task Execute_ByDefault_ReturnsTheTwelveMonthsEndingInTheMonthOldestFirst()
    {
        var output = (await _useCase.Execute(new GetIncomeVsExpenseInput { Month = new YearMonth(2026, 10) })).ToList();

        Assert.Equal(12, output.Count);
        Assert.Equal("2025-11", output[0].Month);
        Assert.Equal("2026-10", output[11].Month);
        Assert.Equal(output.Select(o => o.Month).Order(), output.Select(o => o.Month));
        await _reportQueries.Received(1).SumByMonthAsync(new DateOnly(2025, 11, 1), new DateOnly(2026, 10, 31));
    }

    [Fact]
    public async Task Execute_MonthsWithoutTransactions_AreFilledWithZeros()
    {
        _reportQueries.SumByMonthAsync(new DateOnly(2026, 8, 1), new DateOnly(2026, 10, 31))
            .Returns([new MonthTotals(new YearMonth(2026, 10), 8000m, 2210m), new MonthTotals(new YearMonth(2026, 8), 8000m, 4000m)]);

        var output = await _useCase.Execute(new GetIncomeVsExpenseInput { Month = new YearMonth(2026, 10), Months = 3 });

        Assert.Equal(
            [
                new GetIncomeVsExpenseItemOutput(new YearMonth(2026, 8), 8000m, 4000m, 4000m),
                new GetIncomeVsExpenseItemOutput(new YearMonth(2026, 9), 0m, 0m, 0m),
                new GetIncomeVsExpenseItemOutput(new YearMonth(2026, 10), 8000m, 2210m, 5790m)
            ],
            output);
    }

    [Fact]
    public async Task Execute_HistoryWithoutTransactions_ReturnsZerosForEveryMonth()
    {
        var output = await _useCase.Execute(new GetIncomeVsExpenseInput { Month = new YearMonth(2026, 10) });

        Assert.Equal(12, output.Count());
        Assert.All(output, o => Assert.Equal((0m, 0m, 0m), (o.Income, o.Expense, o.Balance)));
    }

    [Fact]
    public async Task Execute_SeriesCrossingTheYear_StartsInThePreviousYear()
    {
        _reportQueries.SumByMonthAsync(new DateOnly(2025, 11, 1), new DateOnly(2026, 2, 28))
            .Returns([new MonthTotals(new YearMonth(2025, 12), 7500m, 2700m), new MonthTotals(new YearMonth(2026, 1), 7500m, 2800m)]);

        var output = (await _useCase.Execute(new GetIncomeVsExpenseInput { Month = new YearMonth(2026, 2), Months = 4 })).ToList();

        Assert.Equal(["2025-11", "2025-12", "2026-01", "2026-02"], output.Select(o => o.Month));
        Assert.Equal(4800m, output[1].Balance);
        Assert.Equal(4700m, output[2].Balance);
    }

    [Fact]
    public async Task Execute_OneMonth_ReturnsOnlyThatMonth()
    {
        var output = await _useCase.Execute(new GetIncomeVsExpenseInput { Month = new YearMonth(2026, 10), Months = 1 });

        Assert.Equal("2026-10", Assert.Single(output).Month);
        await _reportQueries.Received(1).SumByMonthAsync(new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 31));
    }

    [Fact]
    public async Task Execute_OnlyIncomeOrOnlyExpense_BalancesIncomeMinusExpense()
    {
        _reportQueries.SumByMonthAsync(new DateOnly(2026, 9, 1), new DateOnly(2026, 10, 31))
            .Returns([new MonthTotals(new YearMonth(2026, 9), 8000m, 0m), new MonthTotals(new YearMonth(2026, 10), 0m, 1200m)]);

        var output = (await _useCase.Execute(new GetIncomeVsExpenseInput { Month = new YearMonth(2026, 10), Months = 2 })).ToList();

        Assert.Equal(8000m, output[0].Balance);
        Assert.Equal(-1200m, output[1].Balance);
    }

    [Fact]
    public async Task Execute_SeriesEndingInTheLastMonthOfTheCalendar_ReadsUpToItsLastDay()
    {
        _reportQueries.SumByMonthAsync(new DateOnly(9999, 11, 1), new DateOnly(9999, 12, 31))
            .Returns([new MonthTotals(new YearMonth(9999, 12), 100m, 40m)]);

        var output = await _useCase.Execute(new GetIncomeVsExpenseInput { Month = new YearMonth(9999, 12), Months = 2 });

        Assert.Equal(
            [
                new GetIncomeVsExpenseItemOutput(new YearMonth(9999, 11), 0m, 0m, 0m),
                new GetIncomeVsExpenseItemOutput(new YearMonth(9999, 12), 100m, 40m, 60m)
            ],
            output);
    }

    [Theory]
    [InlineData(1, 1, 2)]
    [InlineData(1, 11, 12)]
    [InlineData(2, 11, 24)]
    public async Task Execute_SeriesStartingBeforeTheCalendar_IsRefused(int year, int month, int months)
    {
        await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new GetIncomeVsExpenseInput { Month = new YearMonth(year, month), Months = months }));

        await _reportQueries.DidNotReceive().SumByMonthAsync(Arg.Any<DateOnly>(), Arg.Any<DateOnly>());
    }

    [Theory]
    [InlineData(1, 1, 1)]
    [InlineData(1, 12, 12)]
    [InlineData(2, 12, 24)]
    public async Task Execute_SeriesStartingInTheFirstMonthOfTheCalendar_ReturnsEveryMonth(int year, int month, int months)
    {
        var output = (await _useCase.Execute(new GetIncomeVsExpenseInput { Month = new YearMonth(year, month), Months = months })).ToList();

        Assert.Equal(months, output.Count);
        Assert.Equal("0001-01", output[0].Month);
    }

    [Fact]
    public async Task Execute_WithoutMonth_EndsInTheCurrentMonthInSaoPaulo()
    {
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 10, 1, 2, 0, 0, TimeSpan.Zero));

        var output = await _useCase.Execute(new GetIncomeVsExpenseInput());

        Assert.Equal("2026-09", output.Last().Month);
        await _reportQueries.Received(1).SumByMonthAsync(new DateOnly(2025, 10, 1), new DateOnly(2026, 9, 30));
    }
}
