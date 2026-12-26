using Denarius.Application.Reports;
using Denarius.Application.Reports.GetCumulativeExpenseComparison;
using Denarius.Application.Shared;
using NSubstitute;

namespace Denarius.Application.Tests.Reports.GetCumulativeExpenseComparison;

public class GetCumulativeExpenseComparisonUseCaseTests
{
    private readonly IReportQueries _reportQueries = Substitute.For<IReportQueries>();
    private readonly TimeProvider _timeProvider = Substitute.For<TimeProvider>();
    private readonly IGetCumulativeExpenseComparisonUseCase _useCase;

    public GetCumulativeExpenseComparisonUseCaseTests()
    {
        _useCase = new GetCumulativeExpenseComparisonUseCase(_reportQueries, _timeProvider);
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 10, 3, 15, 0, 0, TimeSpan.Zero));
        _reportQueries.SumExpensesByDayAsync(Arg.Any<DateOnly>(), Arg.Any<DateOnly>()).Returns([]);
    }

    /// <summary>The daily expenses of the report month and the month before, read in a single range.</summary>
    private void Expenses(YearMonth month, params DayExpense[] expenses) =>
        _reportQueries.SumExpensesByDayAsync(month.AddMonths(-1).FirstDay, month.LastDay).Returns(expenses);

    [Fact]
    public async Task Execute_PastMonth_AccumulatesEveryDayOfTheMonth()
    {
        var september = new YearMonth(2026, 9);
        Expenses(september, new DayExpense(new DateOnly(2026, 9, 3), 100m), new DayExpense(new DateOnly(2026, 9, 10), 250m));

        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = september });

        var series = output.CurrentMonth.ToList();
        Assert.Equal(Enumerable.Range(1, 30), series.Select(d => d.Day));
        Assert.Equal(new AccumulatedExpenseOutput(2, 0m), series[1]);
        Assert.Equal(new AccumulatedExpenseOutput(3, 100m), series[2]);
        Assert.Equal(new AccumulatedExpenseOutput(9, 100m), series[8]);
        Assert.Equal(new AccumulatedExpenseOutput(10, 350m), series[9]);
        Assert.Equal(new AccumulatedExpenseOutput(30, 350m), series[29]);
        Assert.Equal(30, output.DaysInCurrentMonth);
        Assert.Equal(31, output.DaysInPreviousMonth);
    }

    [Fact]
    public async Task Execute_MonthWithoutExpenses_ReturnsZeroForEveryDay()
    {
        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = new YearMonth(2026, 6) });

        Assert.Equal(30, output.CurrentMonth.Count());
        Assert.Equal(31, output.PreviousMonth.Count());
        Assert.All(output.CurrentMonth.Concat(output.PreviousMonth), d => Assert.Equal(0m, d.Accumulated));
    }

    [Fact]
    public async Task Execute_CurrentMonth_GoesUpToTheLastExpenseAndKeepsThePreviousMonthWhole()
    {
        var october = new YearMonth(2026, 10);
        Expenses(october,
            new DayExpense(new DateOnly(2026, 9, 1), 100m),
            new DayExpense(new DateOnly(2026, 9, 28), 70m),
            new DayExpense(new DateOnly(2026, 10, 1), 150m),
            new DayExpense(new DateOnly(2026, 10, 2), 60m),
            new DayExpense(new DateOnly(2026, 10, 10), 2000m));

        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = october });

        Assert.Equal(Enumerable.Range(1, 10), output.CurrentMonth.Select(d => d.Day));
        Assert.Equal(new AccumulatedExpenseOutput(1, 150m), output.CurrentMonth.First());
        Assert.All(output.CurrentMonth.Skip(1).Take(8), d => Assert.Equal(210m, d.Accumulated));
        Assert.Equal(new AccumulatedExpenseOutput(10, 2210m), output.CurrentMonth.Last());
        Assert.Equal(30, output.PreviousMonth.Count());
        Assert.Equal(new AccumulatedExpenseOutput(30, 170m), output.PreviousMonth.Last());
        Assert.Equal(31, output.DaysInCurrentMonth);
        Assert.Equal(30, output.DaysInPreviousMonth);
    }

    [Fact]
    public async Task Execute_CurrentMonth_WithoutLaterExpenses_StopsAtToday()
    {
        var october = new YearMonth(2026, 10);
        Expenses(october, new DayExpense(new DateOnly(2026, 10, 1), 150m), new DayExpense(new DateOnly(2026, 10, 2), 60m));

        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = october });

        Assert.Equal(
            [new AccumulatedExpenseOutput(1, 150m), new AccumulatedExpenseOutput(2, 210m), new AccumulatedExpenseOutput(3, 210m)],
            output.CurrentMonth);
    }

    [Fact]
    public async Task Execute_CurrentMonth_ExpenseOnTheLastDay_CoversTheWholeMonth()
    {
        var october = new YearMonth(2026, 10);
        Expenses(october, new DayExpense(new DateOnly(2026, 10, 2), 60m), new DayExpense(new DateOnly(2026, 10, 31), 40m));

        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = october });

        Assert.Equal(31, output.CurrentMonth.Count());
        Assert.Equal(new AccumulatedExpenseOutput(31, 100m), output.CurrentMonth.Last());
    }

    [Fact]
    public async Task Execute_MonthAfterTheCurrentOne_PreviousMonthGoesUpToItsLastExpense()
    {
        var november = new YearMonth(2026, 11);
        Expenses(november, new DayExpense(new DateOnly(2026, 10, 7), 80m), new DayExpense(new DateOnly(2026, 11, 20), 500m));

        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = november });

        Assert.Empty(output.CurrentMonth);
        Assert.Equal(Enumerable.Range(1, 7), output.PreviousMonth.Select(d => d.Day));
        Assert.Equal(new AccumulatedExpenseOutput(7, 80m), output.PreviousMonth.Last());
    }

    [Fact]
    public async Task Execute_MonthAfterTheCurrentOne_HasNoDaysAndComparesWithTheCurrentMonthUpToToday()
    {
        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = new YearMonth(2026, 11) });

        Assert.Empty(output.CurrentMonth);
        Assert.Equal([1, 2, 3], output.PreviousMonth.Select(d => d.Day));
        Assert.Equal(30, output.DaysInCurrentMonth);
        Assert.Equal(31, output.DaysInPreviousMonth);
    }

    [Fact]
    public async Task Execute_FutureMonths_HaveNoDays()
    {
        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = new YearMonth(2028, 2) });

        Assert.Empty(output.CurrentMonth);
        Assert.Empty(output.PreviousMonth);
        Assert.Equal(29, output.DaysInCurrentMonth);
        Assert.Equal(31, output.DaysInPreviousMonth);
    }

    [Fact]
    public async Task Execute_January_ComparesWithDecemberOfThePreviousYear()
    {
        var january = new YearMonth(2026, 1);
        Expenses(january, new DayExpense(new DateOnly(2025, 12, 20), 800m), new DayExpense(new DateOnly(2026, 1, 15), 900m));

        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = january });

        Assert.Equal(31, output.CurrentMonth.Count());
        Assert.Equal(31, output.PreviousMonth.Count());
        Assert.Equal(900m, output.CurrentMonth.Last().Accumulated);
        Assert.Equal(800m, output.PreviousMonth.Last().Accumulated);
        Assert.Equal(0m, output.PreviousMonth.Single(d => d.Day == 19).Accumulated);
        await _reportQueries.Received(1).SumExpensesByDayAsync(new DateOnly(2025, 12, 1), new DateOnly(2026, 1, 31));
    }

    [Fact]
    public async Task Execute_February_HasItsOwnNumberOfDays()
    {
        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = new YearMonth(2026, 2) });

        Assert.Equal(28, output.CurrentMonth.Count());
        Assert.Equal(28, output.DaysInCurrentMonth);
        Assert.Equal(31, output.DaysInPreviousMonth);
    }

    [Fact]
    public async Task Execute_LastMonthOfTheCalendar_ReadsUpToItsLastDay()
    {
        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = new YearMonth(9999, 12) });

        Assert.Empty(output.CurrentMonth);
        Assert.Empty(output.PreviousMonth);
        Assert.Equal(31, output.DaysInCurrentMonth);
        Assert.Equal(30, output.DaysInPreviousMonth);
        await _reportQueries.Received(1).SumExpensesByDayAsync(new DateOnly(9999, 11, 1), new DateOnly(9999, 12, 31));
    }

    [Fact]
    public async Task Execute_FirstMonthOfTheCalendar_IsRefusedBecauseThereIsNoMonthBefore()
    {
        await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = new YearMonth(1, 1) }));

        await _reportQueries.DidNotReceive().SumExpensesByDayAsync(Arg.Any<DateOnly>(), Arg.Any<DateOnly>());
    }

    [Fact]
    public async Task Execute_SecondMonthOfTheCalendar_ReadsFromItsFirstDay()
    {
        await _useCase.Execute(new GetCumulativeExpenseComparisonInput { Month = new YearMonth(1, 2) });

        await _reportQueries.Received(1).SumExpensesByDayAsync(new DateOnly(1, 1, 1), new DateOnly(1, 2, 28));
    }

    [Fact]
    public async Task Execute_WithoutMonth_ComparesTheCurrentMonthInSaoPaulo()
    {
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 10, 1, 2, 0, 0, TimeSpan.Zero));

        var output = await _useCase.Execute(new GetCumulativeExpenseComparisonInput());

        Assert.Equal(30, output.CurrentMonth.Count());
        Assert.Equal(30, output.DaysInCurrentMonth);
        Assert.Equal(31, output.DaysInPreviousMonth);
        await _reportQueries.Received(1).SumExpensesByDayAsync(new DateOnly(2026, 8, 1), new DateOnly(2026, 9, 30));
    }
}
