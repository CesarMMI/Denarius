using Denarius.Application.Reports;
using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Reports;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Reports;

public class ReportQueriesTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    private static readonly DateOnly SeptemberStart = new(2026, 9, 1);
    private static readonly DateOnly SeptemberEnd = new(2026, 9, 30);

    private int _created;
    private Account? _account;

    public async Task InitializeAsync()
    {
        await using var context = fixture.CreateContext();
        await context.Database.ExecuteSqlRawAsync("""TRUNCATE TABLE "Transactions", "Categories", "Accounts" CASCADE""");
    }

    public Task DisposeAsync() => Task.CompletedTask;

    /// <summary>A time that grows at each call, so that what is added later is also created later.</summary>
    private DateTime NextCreation() => new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMinutes(_created++);

    private async Task<Category> AddCategoryAsync(string name = "Mercado", string color = "#FF0000")
    {
        await using var context = fixture.CreateContext();
        var category = new Category(new Name(name), new Color(color)) { CreatedAt = NextCreation() };
        context.Categories.Add(category);
        await context.SaveChangesAsync();

        return category;
    }

    /// <summary>Adds the transactions, all in the same account, with creation times that grow in the order given.</summary>
    private async Task AddAsync(Category category, params (string Description, DateOnly Date, decimal Value)[] items)
    {
        await using var context = fixture.CreateContext();

        if (_account is null)
            context.Accounts.Add(_account = new Account(new Name("Carteira"), new Color("#0000FF")));

        foreach (var (description, date, value) in items)
            context.Transactions.Add(new Transaction(new Description(description), date, new Money(value), category.Id, _account.Id) { CreatedAt = NextCreation() });

        await context.SaveChangesAsync();
    }

    [Fact]
    public async Task EveryQuery_WithTheExtremesOfTheCalendar_CountsThemAsAnyOtherDay()
    {
        var category = await AddCategoryAsync();
        var (from, middle, to) = (new DateOnly(1, 1, 2), new DateOnly(2026, 11, 30), new DateOnly(9999, 12, 31));
        await AddAsync(category, ("último dia", to, -20m), ("primeiro dia", from, -10m), ("meio", middle, 100m));
        await using var context = fixture.CreateContext();
        var queries = new ReportQueries(context);

        var byMonth = await queries.SumByMonthAsync(from, to);
        var byCategory = await queries.SumExpensesByCategoryAsync(from, to);
        var byDay = await queries.SumExpensesByDayAsync(from, to);
        var transactions = await queries.ListTransactionsAsync(from, to);

        Assert.Equal(
            [new MonthTotals(new YearMonth(1, 1), 0m, 10m), new MonthTotals(new YearMonth(2026, 11), 100m, 0m), new MonthTotals(new YearMonth(9999, 12), 0m, 20m)],
            byMonth.OrderBy(m => m.Month));
        Assert.Equal(30m, Assert.Single(byCategory).Expense);
        Assert.Equal([new DayExpense(from, 10m), new DayExpense(to, 20m)], byDay.OrderBy(e => e.Date));
        Assert.Equal([from, middle, to], transactions.Select(t => t.Date).Order());
    }

    /// <summary>Two transactions on the first and on the last day of the month, and one on each day next to them.</summary>
    [Theory]
    [InlineData(2026, 9)]
    [InlineData(9999, 12)]
    public async Task EveryQuery_WithARange_IncludesBothDaysWhole(int year, int month)
    {
        var (from, to) = (new YearMonth(year, month).FirstDay, new YearMonth(year, month).LastDay);
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("véspera", from.AddDays(-1), -1000m),
            ("primeiro dia", from, -1m),
            ("outra do primeiro dia", from, -2m),
            ("último dia", to, -4m),
            ("outra do último dia", to, -8m));
        // The calendar has no day after 9999-12-31.
        if (to < DateOnly.MaxValue)
            await AddAsync(category, ("dia seguinte", to.AddDays(1), -2000m));
        await using var context = fixture.CreateContext();
        var queries = new ReportQueries(context);

        var byMonth = await queries.SumByMonthAsync(from, to);
        var byCategory = await queries.SumExpensesByCategoryAsync(from, to);
        var byDay = await queries.SumExpensesByDayAsync(from, to);
        var transactions = await queries.ListTransactionsAsync(from, to);

        Assert.Equal(new MonthTotals(new YearMonth(year, month), 0m, 15m), Assert.Single(byMonth));
        Assert.Equal(15m, Assert.Single(byCategory).Expense);
        Assert.Equal([new DayExpense(from, 3m), new DayExpense(to, 12m)], byDay.OrderBy(e => e.Date));
        Assert.Equal(
            ["outra do primeiro dia", "outra do último dia", "primeiro dia", "último dia"],
            transactions.Select(t => t.Description).Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task EveryQuery_WithoutTransactionsInTheRange_IsEmpty()
    {
        await AddAsync(await AddCategoryAsync(), ("agosto", new DateOnly(2026, 8, 31), -10m));
        await using var context = fixture.CreateContext();
        var queries = new ReportQueries(context);

        Assert.Empty(await queries.SumByMonthAsync(SeptemberStart, SeptemberEnd));
        Assert.Empty(await queries.SumExpensesByCategoryAsync(SeptemberStart, SeptemberEnd));
        Assert.Empty(await queries.SumExpensesByDayAsync(SeptemberStart, SeptemberEnd));
        Assert.Empty(await queries.ListTransactionsAsync(SeptemberStart, SeptemberEnd));
    }

    [Fact]
    public async Task Sums_SeparateTheMoneyInFromTheMoneyOut()
    {
        var mercado = await AddCategoryAsync("Mercado", "#ff0000");
        var salario = await AddCategoryAsync("Salário", "#00FF00");
        await AddAsync(mercado, ("Feira", new DateOnly(2026, 9, 3), -50.25m), ("Estorno", new DateOnly(2026, 9, 3), 20m), ("Padaria", new DateOnly(2026, 8, 4), -10m));
        await AddAsync(salario, ("Salário", new DateOnly(2026, 9, 5), 8000m));
        await using var context = fixture.CreateContext();
        var queries = new ReportQueries(context);

        var byMonth = await queries.SumByMonthAsync(new DateOnly(2026, 8, 1), SeptemberEnd);
        var byCategory = await queries.SumExpensesByCategoryAsync(SeptemberStart, SeptemberEnd);
        var byDay = await queries.SumExpensesByDayAsync(SeptemberStart, SeptemberEnd);

        Assert.Equal([new MonthTotals(new YearMonth(2026, 8), 0m, 10m), new MonthTotals(new YearMonth(2026, 9), 8020m, 50.25m)], byMonth.OrderBy(m => m.Month));
        Assert.Equal([new CategoryExpense(mercado.Id, "Mercado", "#FF0000", 50.25m)], byCategory);
        Assert.Equal([new DayExpense(new DateOnly(2026, 9, 3), 50.25m)], byDay);
    }

    [Fact]
    public async Task SumExpensesByCategoryAsync_OrdersByTheLargestExpenseThenByNameInThePortugueseAlphabeticalOrder()
    {
        foreach (var name in new[] { "Zebra", "École", "abacate", "co-op", "Água", "Banana" })
            await AddAsync(await AddCategoryAsync(name), ("Compra", SeptemberStart, -10m));
        await AddAsync(await AddCategoryAsync("Viagem"), ("Compra", SeptemberStart, -15m), ("Outra", SeptemberEnd, -15m));
        await using var context = fixture.CreateContext();

        var expenses = await new ReportQueries(context).SumExpensesByCategoryAsync(SeptemberStart, SeptemberEnd);

        Assert.Equal(["Viagem", "abacate", "Água", "Banana", "co-op", "École", "Zebra"], expenses.Select(e => e.CategoryName));
    }

    [Fact]
    public async Task SumExpensesByCategoryAsync_SameExpenseAndName_OrdersByTheOldestCategory()
    {
        var categories = new List<Category>();
        for (var i = 0; i < 5; i++)
            categories.Add(await AddCategoryAsync("Mercado"));
        foreach (var category in Enumerable.Reverse(categories))
            await AddAsync(category, ("Compra", SeptemberStart, -10m));
        await using var context = fixture.CreateContext();

        var expenses = await new ReportQueries(context).SumExpensesByCategoryAsync(SeptemberStart, SeptemberEnd);

        Assert.Equal(categories.Select(c => c.Id), expenses.Select(e => e.CategoryId));
    }

    [Fact]
    public async Task ListTransactionsAsync_ReturnsEachTransactionWithTheNameAndTheColorOfItsCategory()
    {
        var mercado = await AddCategoryAsync("Mercado", "#FF0000");
        var lazer = await AddCategoryAsync("Lazer", "#00ff00");
        await AddAsync(mercado, ("Feira", new DateOnly(2026, 9, 3), -50m), ("Padaria", new DateOnly(2026, 9, 4), 10m));
        await AddAsync(lazer, ("Cinema", new DateOnly(2026, 9, 5), -40m));
        await using var context = fixture.CreateContext();
        var ids = await context.Transactions.ToDictionaryAsync(t => t.Description.Value, t => t.Id);

        var transactions = await new ReportQueries(context).ListTransactionsAsync(SeptemberStart, SeptemberEnd);

        Assert.Equal(
            [
                new ReportTransaction(ids["Cinema"], new DateOnly(2026, 9, 5), "Cinema", -40m, "Lazer", "#00FF00"),
                new ReportTransaction(ids["Feira"], new DateOnly(2026, 9, 3), "Feira", -50m, "Mercado", "#FF0000"),
                new ReportTransaction(ids["Padaria"], new DateOnly(2026, 9, 4), "Padaria", 10m, "Mercado", "#FF0000")
            ],
            transactions.OrderBy(t => t.Description));
    }

    [Fact]
    public async Task ListTransactionsAsync_AfterTheCategoryChanges_ReturnsItsCurrentNameAndColor()
    {
        var category = await AddCategoryAsync("Mercado", "#FF0000");
        await AddAsync(category, ("Feira", new DateOnly(2026, 9, 3), -50m));
        await using (var context = fixture.CreateContext())
        {
            var stored = await context.Categories.SingleAsync(c => c.Id == category.Id);
            stored.Update(new Name("Feira livre"), new Color("#0000FF"));
            await context.SaveChangesAsync();
        }

        await using var readContext = fixture.CreateContext();
        var transaction = Assert.Single(await new ReportQueries(readContext).ListTransactionsAsync(SeptemberStart, SeptemberEnd));

        Assert.Equal(("Feira livre", "#0000FF"), (transaction.CategoryName, transaction.Color));
    }

    [Fact]
    public async Task ListTransactionsAsync_OrdersByDateDescendingThenByTheMostRecentlyRecorded()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Recente", new DateOnly(2026, 9, 28), -10m),
            ("Lançada primeiro", new DateOnly(2026, 9, 10), -10m),
            ("Lançada por último", new DateOnly(2026, 9, 10), -10m),
            ("Antiga", new DateOnly(2026, 9, 1), -10m));
        await using var context = fixture.CreateContext();

        var transactions = await new ReportQueries(context).ListTransactionsAsync(SeptemberStart, SeptemberEnd);

        Assert.Equal(["Recente", "Lançada por último", "Lançada primeiro", "Antiga"], transactions.Select(t => t.Description));
    }

    [Fact]
    public async Task ListTransactionsAsync_FullTie_OrdersByTheIdAscending()
    {
        var category = await AddCategoryAsync();
        // One save each: in a single one, EF Core would already write the rows in the order of the ids.
        for (var i = 1; i <= 8; i++)
            await AddAsync(category, ($"Empate {i}", SeptemberStart, -10m));
        await using var context = fixture.CreateContext();
        await context.Database.ExecuteSqlRawAsync("""UPDATE "Transactions" SET "CreatedAt" = '2026-09-01T12:00:00Z'""");
        var expected = await context.Transactions.OrderBy(t => t.Id).Select(t => t.Id).ToListAsync();

        var transactions = await new ReportQueries(context).ListTransactionsAsync(SeptemberStart, SeptemberEnd);

        Assert.Equal(expected, transactions.Select(t => t.Id));
    }

    [Fact]
    public async Task EveryQuery_RunsInOneCommandThatReadsOnlyWhatTheReportsUse()
    {
        await AddAsync(await AddCategoryAsync(), ("Feira", SeptemberStart, -10m));
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);
        var queries = new ReportQueries(context);

        await queries.SumByMonthAsync(SeptemberStart, SeptemberEnd);
        await queries.SumExpensesByCategoryAsync(SeptemberStart, SeptemberEnd);
        await queries.SumExpensesByDayAsync(SeptemberStart, SeptemberEnd);
        await queries.ListTransactionsAsync(SeptemberStart, SeptemberEnd);

        Assert.Equal(4, commands.Count);
        Assert.All(commands.Take(3), command => Assert.Contains("GROUP BY", command));
        Assert.All(new[] { commands[1], commands[3] }, command => Assert.Contains("ORDER BY", command));
        Assert.All(commands, command => Assert.DoesNotContain("UpdatedAt", command));
        Assert.DoesNotContain("AccountId", commands[3]);
        Assert.Empty(context.ChangeTracker.Entries());
    }
}
