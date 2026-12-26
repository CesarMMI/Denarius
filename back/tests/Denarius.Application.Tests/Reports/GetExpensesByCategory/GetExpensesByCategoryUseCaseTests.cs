using Denarius.Application.Reports;
using Denarius.Application.Reports.GetExpensesByCategory;
using Denarius.Application.Shared;
using NSubstitute;

namespace Denarius.Application.Tests.Reports.GetExpensesByCategory;

public class GetExpensesByCategoryUseCaseTests
{
    private static readonly YearMonth September = new(2026, 9);

    private readonly IReportQueries _reportQueries = Substitute.For<IReportQueries>();
    private readonly TimeProvider _timeProvider = Substitute.For<TimeProvider>();
    private readonly IGetExpensesByCategoryUseCase _useCase;

    public GetExpensesByCategoryUseCaseTests()
    {
        _useCase = new GetExpensesByCategoryUseCase(_reportQueries, _timeProvider);
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 10, 3, 15, 0, 0, TimeSpan.Zero));
        _reportQueries.SumExpensesByCategoryAsync(Arg.Any<DateOnly>(), Arg.Any<DateOnly>()).Returns([]);
    }

    private static CategoryExpense Expense(string name, decimal expense, string color = "#43A047") => new(Guid.NewGuid(), name, color, expense);

    private void Expenses(params CategoryExpense[] expenses) =>
        _reportQueries.SumExpensesByCategoryAsync(new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 30)).Returns(expenses);

    [Fact]
    public async Task Execute_MonthWithoutExpenses_ReturnsAZeroTotalAndNoItems()
    {
        var output = await _useCase.Execute(new GetExpensesByCategoryInput { Month = September });

        Assert.Equal(0m, output.Total);
        Assert.Empty(output.Items);
    }

    [Fact]
    public async Task Execute_ListsTheCategoriesLargestFirstWithTheirShareOfTheTotal()
    {
        var mercado = Expense("Mercado", 600m, "#43A047");
        var lazer = Expense("Lazer", 300m, "#FDD835");
        var transporte = Expense("Transporte", 100m, "#00ACC1");
        Expenses(mercado, lazer, transporte);

        var output = await _useCase.Execute(new GetExpensesByCategoryInput { Month = September });

        Assert.Equal(1000m, output.Total);
        Assert.Equal(
            [
                new CategoryExpenseOutput(mercado.CategoryId, "Mercado", "#43A047", 600m, 60m),
                new CategoryExpenseOutput(lazer.CategoryId, "Lazer", "#FDD835", 300m, 30m),
                new CategoryExpenseOutput(transporte.CategoryId, "Transporte", "#00ACC1", 100m, 10m)
            ],
            output.Items);
    }

    /// <summary>The query already orders them: the largest first and, for the same amount, by name.</summary>
    [Fact]
    public async Task Execute_SameAmount_KeepsTheOrderOfTheQuery()
    {
        Expenses(Expense("Mercado", 200m), Expense("Lazer", 100m), Expense("Transporte", 100m));

        var output = await _useCase.Execute(new GetExpensesByCategoryInput { Month = September });

        Assert.Equal(["Mercado", "Lazer", "Transporte"], output.Items.Select(i => i.CategoryName));
    }

    [Fact]
    public async Task Execute_Percentages_AreRoundedToTwoDecimals()
    {
        Expenses(Expense("Lazer", 100m), Expense("Mercado", 100m), Expense("Transporte", 100m));

        var output = await _useCase.Execute(new GetExpensesByCategoryInput { Month = September });

        Assert.All(output.Items, item => Assert.Equal(33.33m, item.Percentage));
    }

    [Fact]
    public async Task Execute_EightCategories_ListsEveryOne()
    {
        Expenses(Enumerable.Range(1, 8).Select(i => Expense($"Categoria {i}", i * 10m)).ToArray());

        var output = await _useCase.Execute(new GetExpensesByCategoryInput { Month = September });

        Assert.Equal(8, output.Items.Count());
        Assert.DoesNotContain(output.Items, i => i.CategoryName == "Outras");
        Assert.Equal(360m, output.Total);
    }

    [Fact]
    public async Task Execute_MoreThanEightCategories_AddsTheSmallestUpIntoOutras()
    {
        Expenses(Enumerable.Range(1, 10).Reverse().Select(i => Expense($"Categoria {i:00}", i * 100m)).ToArray());

        var output = await _useCase.Execute(new GetExpensesByCategoryInput { Month = September });

        var items = output.Items.ToList();
        Assert.Equal(5500m, output.Total);
        Assert.Equal(8, items.Count);
        Assert.Equal(["Categoria 10", "Categoria 09", "Categoria 08", "Categoria 07", "Categoria 06", "Categoria 05", "Categoria 04"], items.Take(7).Select(i => i.CategoryName));
        Assert.Equal(new CategoryExpenseOutput(null, "Outras", null, 600m, 10.91m), items[7]);
        Assert.Equal(output.Total, items.Sum(i => i.Amount));
    }

    [Fact]
    public async Task Execute_OutrasAddingUpToMoreThanSomeCategories_StaysLast()
    {
        var shown = Enumerable.Range(1, 7).Select(i => Expense($"Categoria {i}", 100m));
        var tail = Enumerable.Range(1, 3).Select(i => Expense($"Pequena {i}", 90m));
        Expenses(shown.Concat(tail).ToArray());

        var output = await _useCase.Execute(new GetExpensesByCategoryInput { Month = September });

        var outras = output.Items.Last();
        Assert.Equal("Outras", outras.CategoryName);
        Assert.Equal(270m, outras.Amount);
        Assert.Equal(27.84m, outras.Percentage);
    }

    [Fact]
    public async Task Execute_December_ReadsUpToItsLastDay()
    {
        await _useCase.Execute(new GetExpensesByCategoryInput { Month = new YearMonth(2026, 12) });

        await _reportQueries.Received(1).SumExpensesByCategoryAsync(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31));
    }

    [Fact]
    public async Task Execute_LastMonthOfTheCalendar_ReadsUpToItsLastDay()
    {
        await _useCase.Execute(new GetExpensesByCategoryInput { Month = new YearMonth(9999, 12) });

        await _reportQueries.Received(1).SumExpensesByCategoryAsync(new DateOnly(9999, 12, 1), new DateOnly(9999, 12, 31));
    }

    [Fact]
    public async Task Execute_WithoutMonth_ReadsTheCurrentMonthInSaoPaulo()
    {
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 10, 1, 2, 0, 0, TimeSpan.Zero));

        await _useCase.Execute(new GetExpensesByCategoryInput());

        await _reportQueries.Received(1).SumExpensesByCategoryAsync(new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 30));
    }
}
