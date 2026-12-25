using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Repositories;

public class CategoryRepositoryTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    /// <summary>A page that fits every category of these tests.</summary>
    private static readonly Page AllItems = new(1, Page.MaxSize);

    public async Task InitializeAsync()
    {
        await using var context = fixture.CreateContext();
        await context.Database.ExecuteSqlRawAsync("""TRUNCATE TABLE "Transactions", "Categories", "Accounts" CASCADE""");
    }

    public Task DisposeAsync() => Task.CompletedTask;

    private static DateTime Utc(int year, int month, int day, int hour = 0, int minute = 0, int second = 0, int millisecond = 0) =>
        new(year, month, day, hour, minute, second, millisecond, DateTimeKind.Utc);

    /// <summary>The month of August 2026, as the list asks for it: from its first day to its last one, both included.</summary>
    private static CategoryListQuery August(CategoryListQuery query) => query with { From = new DateOnly(2026, 8, 1), To = new DateOnly(2026, 8, 31) };

    private static DateOnly Day(int year, int month, int day) => new(year, month, day);

    private int _created;
    private Account? _account;

    /// <summary>Adds a category created after the ones before it.</summary>
    private async Task<Category> AddCategoryAsync(string name, string color = "#FF0000")
    {
        await using var context = fixture.CreateContext();
        var category = new Category(new Name(name), new Color(color)) { CreatedAt = Utc(2026, 1, 1).AddMinutes(_created++) };
        context.Categories.Add(category);
        await context.SaveChangesAsync();

        return category;
    }

    private async Task AddTransactionsAsync(Category category, params (DateOnly Date, decimal Value)[] items)
    {
        await using var context = fixture.CreateContext();

        if (_account is null)
        {
            _account = new Account(new Name("Carteira"), new Color("#0000FF"));
            context.Accounts.Add(_account);
        }

        foreach (var (date, value) in items)
            context.Transactions.Add(new Transaction(new Description("Lançamento"), date, new Money(value), category.Id, _account.Id));

        await context.SaveChangesAsync();
    }

    private async Task<List<CategoryUsage>> ListAsync(CategoryListQuery query)
    {
        await using var context = fixture.CreateContext();

        return (await new CategoryRepository(context).ListWithUsageAsync(query, AllItems)).Items.ToList();
    }

    private async Task<List<string>> ListNamesAsync(CategoryListQuery query) =>
        (await ListAsync(query)).Select(c => c.Category.Name.Value).ToList();

    // Search by name (until 2026-11-16, the GetAllAsync_* tests, with the same assertions).

    private async Task AddSearchCategoriesAsync()
    {
        await AddCategoryAsync("Mercado");
        await AddCategoryAsync("Educação", "#00FF00");
    }

    [Theory]
    [InlineData("Mer", "Mercado")]
    [InlineData("mer", "Mercado")]
    [InlineData("MERCADO", "Mercado")]
    [InlineData("Educa", "Educação")]
    [InlineData("educação", "Educação")]
    [InlineData("EDUCAÇÃO", "Educação")]
    [InlineData("educacao", "Educação")]
    [InlineData("EDUCACAO", "Educação")]
    public async Task ListWithUsageAsync_WithName_IgnoresCaseAndAccents(string name, string expected)
    {
        await AddSearchCategoriesAsync();

        var categories = await ListAsync(new CategoryListQuery { Name = name });

        Assert.Equal([expected], categories.Select(c => c.Category.Name.Value));
    }

    [Fact]
    public async Task ListWithUsageAsync_WithNameMatchingNothing_ReturnsEmpty()
    {
        await AddSearchCategoriesAsync();

        var categories = await ListAsync(new CategoryListQuery { Name = "Lazer" });

        Assert.Empty(categories);
    }

    [Fact]
    public async Task ListWithUsageAsync_WithLikeWildcards_TreatsThemAsText()
    {
        await AddSearchCategoriesAsync();

        Assert.Empty(await ListAsync(new CategoryListQuery { Name = "%" }));
        Assert.Empty(await ListAsync(new CategoryListQuery { Name = "_" }));
    }

    // Usage, filters and order (until 2026-11-16, in ListCategoriesUseCaseTests, with the same data and assertions).

    [Fact]
    public async Task ListWithUsageAsync_NoFilters_ReturnsAllCategoriesOrderedByNameAscending()
    {
        await AddCategoryAsync("Mercado", "#00FF00");
        await AddCategoryAsync("Lazer");

        Assert.Equal(["Lazer", "Mercado"], await ListNamesAsync(new CategoryListQuery()));
    }

    [Fact]
    public async Task ListWithUsageAsync_CalculatesTransactionCountAndBalancePerCategory()
    {
        var lazer = await AddCategoryAsync("Lazer");
        await AddCategoryAsync("Mercado", "#00FF00");
        await AddTransactionsAsync(lazer, (Day(2026, 8, 5), 1000m), (Day(2026, 8, 10), -100m));

        var output = await ListAsync(new CategoryListQuery());

        var lazerOutput = output.Single(o => o.Category.Name.Value == "Lazer");
        var mercadoOutput = output.Single(o => o.Category.Name.Value == "Mercado");
        Assert.Equal(2, lazerOutput.TransactionCount);
        Assert.Equal(900m, lazerOutput.Balance);
        Assert.Equal(0, mercadoOutput.TransactionCount);
        Assert.Equal(0m, mercadoOutput.Balance);
    }

    [Theory]
    [InlineData(true, "Lazer")]
    [InlineData(false, "Mercado")]
    public async Task ListWithUsageAsync_WithTransaction_KeepsCategoriesWithOrWithoutTransactions(bool withTransaction, string expected)
    {
        var lazer = await AddCategoryAsync("Lazer");
        await AddCategoryAsync("Mercado", "#00FF00");
        await AddTransactionsAsync(lazer, (Day(2026, 8, 10), -100m));

        var output = await ListAsync(new CategoryListQuery { WithTransaction = withTransaction });

        Assert.Equal(expected, Assert.Single(output).Category.Name.Value);
    }

    [Fact]
    public async Task ListWithUsageAsync_WithMonth_OnlyConsidersTransactionsWithinTheMonth()
    {
        var lazer = await AddCategoryAsync("Lazer");
        await AddTransactionsAsync(lazer,
            (Day(2026, 8, 1), 100m),
            (Day(2026, 8, 31), 50m),
            (Day(2026, 9, 1), 500m),
            (Day(2026, 7, 31), 300m));

        var output = await ListAsync(August(new CategoryListQuery()));

        var lazerOutput = Assert.Single(output);
        Assert.Equal(2, lazerOutput.TransactionCount);
        Assert.Equal(150m, lazerOutput.Balance);
    }

    [Fact]
    public async Task ListWithUsageAsync_WithMonth_KeepsTheFirstAndTheLastDayOfTheMonth()
    {
        var lazer = await AddCategoryAsync("Lazer");
        await AddTransactionsAsync(lazer,
            (Day(2026, 7, 31), 1m),
            (Day(2026, 8, 1), 10m),
            (Day(2026, 8, 31), 20m),
            (Day(2026, 9, 1), 100m));

        var lazerOutput = Assert.Single(await ListAsync(August(new CategoryListQuery())));

        Assert.Equal(2, lazerOutput.TransactionCount);
        Assert.Equal(30m, lazerOutput.Balance);
    }

    [Fact]
    public async Task ListWithUsageAsync_WithTheLastMonthOfTheCalendar_KeepsItsFirstAndLastDays()
    {
        var lazer = await AddCategoryAsync("Lazer");
        await AddTransactionsAsync(lazer,
            (Day(9999, 11, 30), 1m),
            (Day(9999, 12, 1), 10m),
            (Day(9999, 12, 31), 20m),
            (Day(9999, 12, 31), 40m));

        var output = Assert.Single(await ListAsync(new CategoryListQuery { From = new DateOnly(9999, 12, 1), To = new DateOnly(9999, 12, 31) }));

        Assert.Equal(3, output.TransactionCount);
        Assert.Equal(70m, output.Balance);
    }

    [Fact]
    public async Task ListWithUsageAsync_WithTheFirstDayAccepted_CountsAndSumsIt()
    {
        var lazer = await AddCategoryAsync("Lazer");
        await AddTransactionsAsync(lazer, (Day(1, 1, 2), 10m), (Day(1, 2, 1), 100m), (Day(9999, 12, 31), 1000m));

        var ofItsMonth = Assert.Single(await ListAsync(new CategoryListQuery { From = Day(1, 1, 1), To = Day(1, 1, 31) }));
        var ofEveryDate = Assert.Single(await ListAsync(new CategoryListQuery()));

        Assert.Equal((1, 10m), (ofItsMonth.TransactionCount, ofItsMonth.Balance));
        Assert.Equal((3, 1110m), (ofEveryDate.TransactionCount, ofEveryDate.Balance));
    }

    [Fact]
    public async Task ListWithUsageAsync_HasTransactions_ConsidersTransactionsOfAnyMonth()
    {
        var lazer = await AddCategoryAsync("Lazer");
        await AddCategoryAsync("Mercado", "#00FF00");
        await AddTransactionsAsync(lazer, (Day(2026, 9, 1), 500m));

        var output = await ListAsync(August(new CategoryListQuery()));

        var lazerOutput = output.Single(o => o.Category.Name.Value == "Lazer");
        Assert.Equal(0, lazerOutput.TransactionCount);
        Assert.True(lazerOutput.HasTransactions);
        Assert.False(output.Single(o => o.Category.Name.Value == "Mercado").HasTransactions);
    }

    [Fact]
    public async Task ListWithUsageAsync_WithTransactionAndMonth_ConsidersOnlyTheTransactionsOfTheMonth()
    {
        var lazer = await AddCategoryAsync("Lazer");
        var mercado = await AddCategoryAsync("Mercado", "#00FF00");
        await AddTransactionsAsync(lazer, (Day(2026, 9, 1), 500m));
        await AddTransactionsAsync(mercado, (Day(2026, 8, 2), 10m));

        Assert.Equal(["Mercado"], await ListNamesAsync(August(new CategoryListQuery { WithTransaction = true })));
        Assert.Equal(["Lazer"], await ListNamesAsync(August(new CategoryListQuery { WithTransaction = false })));
    }

    [Fact]
    public async Task ListWithUsageAsync_OrderByTransactionCountDescending_OrdersCorrectly()
    {
        var lazer = await AddCategoryAsync("Lazer");
        var mercado = await AddCategoryAsync("Mercado", "#00FF00");
        await AddTransactionsAsync(lazer, (Day(2026, 8, 1), 10m));
        await AddTransactionsAsync(mercado, (Day(2026, 8, 2), 10m), (Day(2026, 8, 3), 10m));

        var names = await ListNamesAsync(new CategoryListQuery { SortBy = CategorySortField.TransactionCount, Ascending = false });

        Assert.Equal(["Mercado", "Lazer"], names);
    }

    [Fact]
    public async Task ListWithUsageAsync_OrderByBalanceAscending_OrdersCorrectly()
    {
        var lazer = await AddCategoryAsync("Lazer");
        var mercado = await AddCategoryAsync("Mercado", "#00FF00");
        await AddTransactionsAsync(lazer, (Day(2026, 8, 1), 500m));
        await AddTransactionsAsync(mercado, (Day(2026, 8, 2), 100m));

        var names = await ListNamesAsync(new CategoryListQuery { SortBy = CategorySortField.Balance, Ascending = true });

        Assert.Equal(["Mercado", "Lazer"], names);
    }

    [Fact]
    public async Task ListWithUsageAsync_NoMatches_ReturnsEmpty()
    {
        await AddCategoryAsync("Lazer");

        Assert.Empty(await ListAsync(new CategoryListQuery { Name = "Inexistente" }));
    }

    // Order (FR-015) and pages (FR-016, scenarios 9 and 10).

    [Theory]
    [InlineData(CategorySortField.TransactionCount, true, new[] { "Mercado", "Lazer" })]
    [InlineData(CategorySortField.TransactionCount, false, new[] { "Lazer", "Mercado" })]
    [InlineData(CategorySortField.Balance, true, new[] { "Lazer", "Mercado" })]
    [InlineData(CategorySortField.Balance, false, new[] { "Mercado", "Lazer" })]
    public async Task ListWithUsageAsync_OrderByAField_FollowsTheDirection(CategorySortField sortBy, bool ascending, string[] expected)
    {
        var lazer = await AddCategoryAsync("Lazer");
        var mercado = await AddCategoryAsync("Mercado");
        await AddTransactionsAsync(lazer, (Day(2026, 8, 1), -10m), (Day(2026, 8, 2), -10m));
        await AddTransactionsAsync(mercado, (Day(2026, 8, 1), 5m));

        Assert.Equal(expected, await ListNamesAsync(new CategoryListQuery { SortBy = sortBy, Ascending = ascending }));
    }

    [Theory]
    [InlineData(true, new[] { "agua", "Agua", "água", "Água", "Banana" })]
    [InlineData(false, new[] { "Banana", "Água", "água", "Agua", "agua" })]
    public async Task ListWithUsageAsync_OrderByName_FollowsThePortugueseAlphabeticalOrder(bool ascending, string[] expected)
    {
        foreach (var name in new[] { "Banana", "Água", "agua", "água", "Agua" })
            await AddCategoryAsync(name);

        Assert.Equal(expected, await ListNamesAsync(new CategoryListQuery { SortBy = CategorySortField.Name, Ascending = ascending }));
    }

    [Theory]
    [InlineData(CategorySortField.TransactionCount, true)]
    [InlineData(CategorySortField.TransactionCount, false)]
    [InlineData(CategorySortField.Balance, true)]
    [InlineData(CategorySortField.Balance, false)]
    public async Task ListWithUsageAsync_OrderByAFieldWithTies_OrdersTheTiesByNameThenCreationAscending(CategorySortField sortBy, bool ascending)
    {
        var second = await AddCategoryAsync("Lazer");
        var first = await AddCategoryAsync("Educação");
        var third = await AddCategoryAsync("Lazer");

        var items = await ListAsync(new CategoryListQuery { SortBy = sortBy, Ascending = ascending });

        Assert.Equal([first.Id, second.Id, third.Id], items.Select(i => i.Category.Id));
    }

    public static TheoryData<CategorySortField, bool> EveryOrdering()
    {
        var data = new TheoryData<CategorySortField, bool>();
        foreach (var field in Enum.GetValues<CategorySortField>())
        {
            data.Add(field, true);
            data.Add(field, false);
        }

        return data;
    }

    [Theory]
    [MemberData(nameof(EveryOrdering))]
    public async Task ListWithUsageAsync_FullTie_OrdersByTheIdAscending(CategorySortField sortBy, bool ascending)
    {
        // Equal in the usage, the name and the creation time, saved one by one from the largest id to the smallest
        // (PostgreSQL orders uuids as their text), so the order of the rows on disk is not the order of the ids.
        var categories = Enumerable.Range(0, 6).Select(_ => new Category(new Name("Igual"), new Color("#FF0000")) { CreatedAt = Utc(2026, 1, 1) });
        foreach (var category in categories.OrderByDescending(c => c.Id.ToString(), StringComparer.Ordinal))
        {
            await using var seed = fixture.CreateContext();
            seed.Categories.Add(category);
            await seed.SaveChangesAsync();
        }

        var items = await ListAsync(new CategoryListQuery { SortBy = sortBy, Ascending = ascending });
        await using var context = fixture.CreateContext();
        var byId = await context.Categories.OrderBy(c => c.Id).Select(c => c.Id).ToListAsync();

        Assert.Equal(byId, items.Select(i => i.Category.Id));
    }

    [Theory]
    [MemberData(nameof(EveryOrdering))]
    public async Task ListWithUsageAsync_EveryPage_TogetherAreTheWholeListWithTheSameUsage(CategorySortField sortBy, bool ascending)
    {
        foreach (var (name, values) in new[]
        {
            ("Mercado", new[] { -10m, -20m }), ("Lazer", new[] { -10m }), ("Salário", new[] { 3000m }), ("Água", Array.Empty<decimal>()),
            ("Lazer", new[] { -30m }), ("Saúde", new[] { -10m, -20m }), ("Educação", Array.Empty<decimal>())
        })
        {
            var category = await AddCategoryAsync(name);
            await AddTransactionsAsync(category, values.Select(v => (Day(2026, 8, 10), v)).Append((Day(2026, 9, 10), -1m)).ToArray());
        }
        var query = August(new CategoryListQuery { SortBy = sortBy, Ascending = ascending });
        await using var context = fixture.CreateContext();
        var repository = new CategoryRepository(context);

        var whole = (await repository.ListWithUsageAsync(query, AllItems)).Items
            .Select(c => (c.Category.Id, c.TransactionCount, c.Balance, c.HasTransactions)).ToList();
        var paged = new List<(Guid, int, decimal, bool)>();
        var totals = new HashSet<int>();
        for (var number = 1; number <= 3; number++)
        {
            var page = await repository.ListWithUsageAsync(query, new Page(number, 3));
            paged.AddRange(page.Items.Select(c => (c.Category.Id, c.TransactionCount, c.Balance, c.HasTransactions)));
            totals.Add(page.Total);
        }

        Assert.Equal(7, whole.Count);
        Assert.Equal(whole, paged);
        Assert.Equal([7], totals);
    }

    [Fact]
    public async Task ListWithUsageAsync_WithFilters_TotalCountsOnlyTheMatchingCategories()
    {
        foreach (var name in new[] { "Lazer 1", "Lazer 2", "Lazer 3", "Lazer 4" })
            await AddTransactionsAsync(await AddCategoryAsync(name), (Day(2026, 8, 1), -10m));
        await AddCategoryAsync("Lazer vazia");
        await AddTransactionsAsync(await AddCategoryAsync("Mercado"), (Day(2026, 8, 1), -10m));
        await using var context = fixture.CreateContext();

        var page = await new CategoryRepository(context).ListWithUsageAsync(new CategoryListQuery { Name = "lazer", WithTransaction = true }, new Page(2, 3));

        Assert.Equal(["Lazer 4"], page.Items.Select(c => c.Category.Name.Value));
        Assert.Equal(4, page.Total);
    }

    [Fact]
    public async Task ListWithUsageAsync_PageAfterTheLast_IsEmptyWithTheTotal()
    {
        await AddCategoryAsync("Lazer");
        await AddCategoryAsync("Mercado");
        await using var context = fixture.CreateContext();

        var page = await new CategoryRepository(context).ListWithUsageAsync(new CategoryListQuery(), new Page(int.MaxValue, Page.MaxSize));

        Assert.Empty(page.Items);
        Assert.Equal(2, page.Total);
    }

    // In the database (FR-017).

    [Fact]
    public async Task ListWithUsageAsync_RunsTheUsageFiltersAndOrderingInTheDatabase()
    {
        var lazer = await AddCategoryAsync("Lazer");
        await AddCategoryAsync("Mercado");
        await AddTransactionsAsync(lazer, (Day(2026, 8, 1), -10m), (Day(2026, 8, 2), -20m));
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);

        var page = await new CategoryRepository(context).ListWithUsageAsync(
            August(new CategoryListQuery { Name = "lazer", WithTransaction = true, SortBy = CategorySortField.Balance }), AllItems);

        Assert.Equal(-30m, Assert.Single(page.Items).Balance);
        // The count, then the page: no transaction is read into the application.
        Assert.Equal(2, commands.Count);
        Assert.All(commands, command => Assert.DoesNotContain("lazer", command, StringComparison.OrdinalIgnoreCase));
        Assert.Contains("count(", commands[0], StringComparison.OrdinalIgnoreCase);
        Assert.Contains("WHERE", commands[1]);
        Assert.Contains("ORDER BY", commands[1]);
        Assert.Contains("sum(", commands[1], StringComparison.OrdinalIgnoreCase);
        Assert.Contains("LIMIT", commands[1]);
    }

    [Fact]
    public async Task ListWithUsageAsync_ReturnsTheCategoriesWithoutTrackingThem()
    {
        await AddCategoryAsync("Lazer");
        await using var context = fixture.CreateContext();

        _ = (await new CategoryRepository(context).ListWithUsageAsync(new CategoryListQuery(), AllItems)).Items.ToList();

        Assert.Empty(context.ChangeTracker.Entries());
    }

    [Fact]
    public async Task GetExistingIdsAsync_ReturnsOnlyTheIdsThatExistWithoutTrackingThem()
    {
        var mercado = await AddCategoryAsync("Mercado");
        var lazer = await AddCategoryAsync("Lazer");
        await using var context = fixture.CreateContext();

        var ids = await new CategoryRepository(context).GetExistingIdsAsync([mercado.Id, Guid.NewGuid(), lazer.Id, mercado.Id]);

        Assert.Equal(new HashSet<Guid> { mercado.Id, lazer.Id }, ids);
        Assert.Empty(context.ChangeTracker.Entries());
    }

    [Fact]
    public async Task GetByIdAsync_RowThatBreaksARuleOfTheEntity_ReturnsItAsSaved()
    {
        var added = await AddCategoryAsync("Lazer");
        var updatedAt = Utc(2026, 2, 3);
        await using (var setup = fixture.CreateContext())
            await setup.Database.ExecuteSqlAsync($"""UPDATE "Categories" SET "Name" = '  ', "UpdatedAt" = {updatedAt} WHERE "Id" = {added.Id}""");

        await using var context = fixture.CreateContext();
        var saved = await new CategoryRepository(context).GetByIdAsync(added.Id);

        Assert.NotNull(saved);
        Assert.Equal(added.Id, saved.Id);
        Assert.Equal("  ", saved.Name.Value);
        Assert.Equal(new Color("#FF0000"), saved.Color);
        Assert.Equal(added.CreatedAt, saved.CreatedAt);
        Assert.Equal(updatedAt, saved.UpdatedAt);
    }

    [Fact]
    public async Task ExistsAsync_TellsWhetherTheIdExists()
    {
        var mercado = await AddCategoryAsync("Mercado");
        await using var context = fixture.CreateContext();
        var repository = new CategoryRepository(context);

        Assert.True(await repository.ExistsAsync(mercado.Id));
        Assert.False(await repository.ExistsAsync(Guid.NewGuid()));
    }
}
