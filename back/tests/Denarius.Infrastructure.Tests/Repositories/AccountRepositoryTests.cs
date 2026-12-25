using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Repositories;

public class AccountRepositoryTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    // "Today" is 2026-09-10 and the month asked for is September, unless a test says otherwise.
    private static readonly DateOnly September = new(2026, 9, 1);
    private static readonly DateOnly Today = new(2026, 9, 10);

    public async Task InitializeAsync()
    {
        await using var context = fixture.CreateContext();
        await context.Database.ExecuteSqlRawAsync("""TRUNCATE TABLE "Transactions", "Categories", "Accounts" CASCADE""");
    }

    public Task DisposeAsync() => Task.CompletedTask;

    private static DateTime Utc(int year, int month, int day, int hour = 0, int minute = 0, int second = 0, int millisecond = 0) =>
        new(year, month, day, hour, minute, second, millisecond, DateTimeKind.Utc);

    private static DateOnly Day(int year, int month, int day) => new(year, month, day);

    /// <summary>A page that fits every account of these tests.</summary>
    private static readonly Page AllItems = new(1, Page.MaxSize);

    private int _created;
    private Category? _category;

    /// <summary>Adds an account created after the ones before it.</summary>
    private async Task<Account> AddAccountAsync(string name)
    {
        await using var context = fixture.CreateContext();
        var account = new Account(new Name(name), new Color("#0000FF")) { CreatedAt = Utc(2026, 1, 1).AddMinutes(_created++) };
        context.Accounts.Add(account);
        await context.SaveChangesAsync();

        return account;
    }

    private async Task AddTransactionsAsync(Account account, params (DateOnly Date, decimal Value)[] items)
    {
        await using var context = fixture.CreateContext();

        if (_category is null)
        {
            _category = new Category(new Name("Mercado"), new Color("#FF0000"));
            context.Categories.Add(_category);
        }

        foreach (var (date, value) in items)
            context.Transactions.Add(new Transaction(new Description("Lançamento"), date, new Money(value), _category.Id, account.Id));

        await context.SaveChangesAsync();
    }

    private async Task<List<AccountBalances>> ListAsync(AccountListQuery query)
    {
        await using var context = fixture.CreateContext();

        return (await new AccountRepository(context).ListWithBalancesAsync(query, AllItems)).Items.ToList();
    }

    private static AccountListQuery Query(DateOnly? monthStart = null)
    {
        var start = monthStart ?? September;

        return new() { MonthStart = start, MonthEnd = new DateOnly(start.Year, start.Month, DateTime.DaysInMonth(start.Year, start.Month)), Today = Today };
    }

    private async Task<List<string>> ListNamesAsync(AccountListQuery query) =>
        (await ListAsync(query)).Select(a => a.Account.Name.Value).ToList();

    [Fact]
    public async Task ListWithBalancesAsync_SumsTheBalanceAtTheEndOfTheMonthTheMonthAndToday()
    {
        var account = await AddAccountAsync("Carteira");
        await AddTransactionsAsync(account,
            (Day(2026, 8, 31), 100m),
            (Day(2026, 9, 1), -30m),
            (Day(2026, 9, 10), -5m),
            (Day(2026, 9, 11), -20m),
            (Day(2026, 9, 30), 7m),
            (Day(2026, 10, 1), 500m));

        var item = Assert.Single(await ListAsync(Query()));

        Assert.Equal(account.Id, item.Account.Id);
        Assert.Equal(52m, item.Balance);
        Assert.Equal(-48m, item.MonthBalance);
        Assert.Equal(65m, item.CurrentBalance);
        Assert.True(item.HasTransactions);
    }

    [Fact]
    public async Task ListWithBalancesAsync_TheMonthAndTodayEndWithTheirLastDayWhole()
    {
        var account = await AddAccountAsync("Carteira");
        await AddTransactionsAsync(account,
            (Day(2026, 9, 10), 1m),
            (Day(2026, 9, 11), 2m),
            (Day(2026, 9, 30), 4m),
            (Day(2026, 9, 30), 8m),
            (Day(2026, 10, 1), 16m));

        var item = Assert.Single(await ListAsync(Query()));

        Assert.Equal(15m, item.Balance);
        Assert.Equal(15m, item.MonthBalance);
        Assert.Equal(1m, item.CurrentBalance);
    }

    [Fact]
    public async Task ListWithBalancesAsync_WithTheLastMonthOfTheCalendar_SumsUpToItsLastDay()
    {
        var account = await AddAccountAsync("Carteira");
        await AddTransactionsAsync(account,
            (Day(9999, 11, 30), 1m),
            (Day(9999, 12, 1), 10m),
            (Day(9999, 12, 31), 20m),
            (Day(9999, 12, 31), 40m));

        var item = Assert.Single(await ListAsync(Query(new DateOnly(9999, 12, 1))));

        Assert.Equal(71m, item.Balance);
        Assert.Equal(70m, item.MonthBalance);
        Assert.Equal(0m, item.CurrentBalance);
    }

    [Fact]
    public async Task ListWithBalancesAsync_WithTheFirstDayAccepted_SumsIt()
    {
        var account = await AddAccountAsync("Carteira");
        await AddTransactionsAsync(account, (Day(1, 1, 2), 10m), (Day(1, 2, 1), 100m), (Day(9999, 12, 31), 1000m));

        var item = Assert.Single(await ListAsync(Query(Day(1, 1, 1))));

        Assert.Equal(10m, item.Balance);
        Assert.Equal(10m, item.MonthBalance);
        Assert.Equal(110m, item.CurrentBalance);
    }

    [Fact]
    public async Task ListWithBalancesAsync_WithAPastMonth_GivesTheBalanceTheAccountClosedThatMonthWith()
    {
        var account = await AddAccountAsync("Carteira");
        await AddTransactionsAsync(account, (Day(2026, 7, 15), 40m), (Day(2026, 8, 10), 100m), (Day(2026, 9, 1), -30m));

        var item = Assert.Single(await ListAsync(Query(new DateOnly(2026, 8, 1))));

        Assert.Equal(140m, item.Balance);
        Assert.Equal(100m, item.MonthBalance);
        Assert.Equal(110m, item.CurrentBalance);
    }

    [Fact]
    public async Task ListWithBalancesAsync_AccountWithoutTransactions_HasZeroBalances()
    {
        await AddAccountAsync("Nova");

        var item = Assert.Single(await ListAsync(Query()));

        Assert.Equal(0m, item.Balance);
        Assert.Equal(0m, item.MonthBalance);
        Assert.Equal(0m, item.CurrentBalance);
        Assert.False(item.HasTransactions);
    }

    [Fact]
    public async Task ListWithBalancesAsync_HasTransactions_ConsidersTransactionsOfAnyDate()
    {
        var future = await AddAccountAsync("Futura");
        await AddTransactionsAsync(future, (Day(2027, 1, 1), 10m));

        var item = Assert.Single(await ListAsync(Query()));

        Assert.True(item.HasTransactions);
        Assert.Equal(0m, item.Balance);
    }

    [Fact]
    public async Task ListWithBalancesAsync_SumsEachAccountOnlyWithItsOwnTransactions()
    {
        var wallet = await AddAccountAsync("Carteira");
        var bank = await AddAccountAsync("Banco");
        await AddTransactionsAsync(wallet, (Day(2026, 9, 1), 10m));
        await AddTransactionsAsync(bank, (Day(2026, 9, 2), 200m));

        var items = await ListAsync(Query());

        Assert.Equal(200m, items.Single(i => i.Account.Id == bank.Id).Balance);
        Assert.Equal(10m, items.Single(i => i.Account.Id == wallet.Id).Balance);
    }

    [Theory]
    [InlineData("cart", "Carteira")]
    [InlineData("CARTEIRA", "Carteira")]
    [InlineData("poupanca", "Poupança")]
    [InlineData("POUPANÇA", "Poupança")]
    [InlineData("pança", "Poupança")]
    public async Task ListWithBalancesAsync_WithName_IgnoresCaseAndAccents(string name, string expected)
    {
        await AddAccountAsync("Carteira");
        await AddAccountAsync("Poupança");

        Assert.Equal([expected], await ListNamesAsync(Query() with { Name = name }));
    }

    [Fact]
    public async Task ListWithBalancesAsync_WithNameMatchingNothing_ReturnsEmpty()
    {
        await AddAccountAsync("Carteira");

        Assert.Empty(await ListAsync(Query() with { Name = "Banco" }));
    }

    [Theory]
    [InlineData(true, new[] { "Usada" })]
    [InlineData(false, new[] { "Sem uso" })]
    public async Task ListWithBalancesAsync_WithTransaction_KeepsAccountsWithOrWithoutTransactionsOfAnyDate(bool withTransaction, string[] expected)
    {
        var used = await AddAccountAsync("Usada");
        await AddAccountAsync("Sem uso");
        await AddTransactionsAsync(used, (Day(2020, 1, 1), 10m));

        Assert.Equal(expected, await ListNamesAsync(Query() with { WithTransaction = withTransaction }));
    }

    [Theory]
    [InlineData(BalanceSign.All, new[] { "Negativa", "Nova", "Positiva", "Zerada" })]
    [InlineData(BalanceSign.Positive, new[] { "Positiva" })]
    [InlineData(BalanceSign.Negative, new[] { "Negativa" })]
    [InlineData(BalanceSign.Zero, new[] { "Nova", "Zerada" })]
    public async Task ListWithBalancesAsync_WithBalanceSign_KeepsAccountsByTheSignOfTheBalanceAtTheEndOfTheMonth(BalanceSign sign, string[] expected)
    {
        var positive = await AddAccountAsync("Positiva");
        var negative = await AddAccountAsync("Negativa");
        var zeroed = await AddAccountAsync("Zerada");
        await AddAccountAsync("Nova");
        // Today the positive account is negative, and next month the negative one is positive: only the end of the month counts.
        await AddTransactionsAsync(positive, (Day(2026, 9, 1), -10m), (Day(2026, 9, 20), 30m));
        await AddTransactionsAsync(negative, (Day(2026, 9, 1), -10m), (Day(2026, 10, 1), 100m));
        await AddTransactionsAsync(zeroed, (Day(2026, 9, 1), 10m), (Day(2026, 9, 2), -10m));

        Assert.Equal(expected, await ListNamesAsync(Query() with { BalanceSign = sign }));
    }

    [Fact]
    public async Task ListWithBalancesAsync_WithCombinedFilters_KeepsOnlyAccountsMatchingAllOfThem()
    {
        var bank = await AddAccountAsync("Banco do Brasil");
        var otherBank = await AddAccountAsync("Banco Inter");
        await AddAccountAsync("Banco Novo");
        var wallet = await AddAccountAsync("Carteira");
        await AddTransactionsAsync(bank, (Day(2026, 9, 1), 100m));
        await AddTransactionsAsync(otherBank, (Day(2026, 9, 1), -100m));
        await AddTransactionsAsync(wallet, (Day(2026, 9, 1), 100m));

        var names = await ListNamesAsync(Query() with { Name = "banco", WithTransaction = true, BalanceSign = BalanceSign.Positive });

        Assert.Equal(["Banco do Brasil"], names);
    }

    [Theory]
    [InlineData(true, new[] { "Ágata", "água", "Banco", "carteira" })]
    [InlineData(false, new[] { "carteira", "Banco", "água", "Ágata" })]
    public async Task ListWithBalancesAsync_OrderByName_FollowsThePortugueseAlphabeticalOrder(bool ascending, string[] expected)
    {
        foreach (var name in new[] { "Banco", "carteira", "água", "Ágata" })
            await AddAccountAsync(name);

        Assert.Equal(expected, await ListNamesAsync(Query() with { SortBy = AccountSortField.Name, Ascending = ascending }));
    }

    [Fact]
    public async Task ListWithBalancesAsync_WithoutSort_OrdersByNameAscending()
    {
        foreach (var name in new[] { "Carteira", "Banco", "Poupança" })
            await AddAccountAsync(name);

        Assert.Equal(["Banco", "Carteira", "Poupança"], await ListNamesAsync(Query()));
    }

    [Theory]
    [InlineData(AccountSortField.Balance, true, new[] { "B", "C", "A" })]
    [InlineData(AccountSortField.Balance, false, new[] { "A", "C", "B" })]
    [InlineData(AccountSortField.MonthBalance, true, new[] { "C", "A", "B" })]
    [InlineData(AccountSortField.MonthBalance, false, new[] { "B", "A", "C" })]
    [InlineData(AccountSortField.CurrentBalance, true, new[] { "B", "A", "C" })]
    [InlineData(AccountSortField.CurrentBalance, false, new[] { "C", "A", "B" })]
    public async Task ListWithBalancesAsync_OrderByABalance_OrdersByThatBalance(AccountSortField sortBy, bool ascending, string[] expected)
    {
        var a = await AddAccountAsync("A");
        var b = await AddAccountAsync("B");
        var c = await AddAccountAsync("C");
        // Balance: A 100, B -50, C 20. Month: A 0, B 10, C -80. Today: A 100, B -60, C 200.
        await AddTransactionsAsync(a, (Day(2026, 8, 1), 100m));
        await AddTransactionsAsync(b, (Day(2026, 8, 1), -60m), (Day(2026, 9, 25), 10m));
        await AddTransactionsAsync(c, (Day(2026, 8, 1), 100m), (Day(2026, 9, 5), 100m), (Day(2026, 9, 20), -180m));

        Assert.Equal(expected, await ListNamesAsync(Query() with { SortBy = sortBy, Ascending = ascending }));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ListWithBalancesAsync_OrderByABalanceWithTies_OrdersTheTiesByNameThenCreationAscending(bool ascending)
    {
        var second = await AddAccountAsync("Conta");
        var first = await AddAccountAsync("Banco");
        var third = await AddAccountAsync("Conta");

        var items = await ListAsync(Query() with { SortBy = AccountSortField.Balance, Ascending = ascending });

        Assert.Equal([first.Id, second.Id, third.Id], items.Select(i => i.Account.Id));
    }

    [Fact]
    public async Task ListWithBalancesAsync_RunsTheBalancesFiltersAndOrderingInOneDatabaseCommand()
    {
        var account = await AddAccountAsync("Carteira");
        await AddAccountAsync("Banco");
        await AddTransactionsAsync(account, (Day(2026, 9, 1), 10m), (Day(2026, 9, 2), 20m));
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);

        var items = await new AccountRepository(context).ListWithBalancesAsync(Query() with
        {
            Name = "carteira",
            WithTransaction = true,
            BalanceSign = BalanceSign.Positive,
            SortBy = AccountSortField.CurrentBalance
        }, AllItems);

        Assert.Single(items.Items);
        // The count, then the page: each one a single command with the balances, the filters and, in the page, the order.
        Assert.Equal(2, commands.Count);
        Assert.DoesNotContain("carteira", commands[0], StringComparison.OrdinalIgnoreCase);
        var command = commands[1];
        Assert.Contains("WHERE", command);
        Assert.Contains("ORDER BY", command);
        Assert.Contains("sum(", command, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("carteira", command, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ListWithBalancesAsync_ReturnsTheAccountsWithoutTrackingThem()
    {
        await AddAccountAsync("Carteira");
        await using var context = fixture.CreateContext();

        _ = (await new AccountRepository(context).ListWithBalancesAsync(Query(), AllItems)).Items.ToList();

        Assert.Empty(context.ChangeTracker.Entries());
    }

    public static TheoryData<AccountSortField, bool> EveryOrdering()
    {
        var data = new TheoryData<AccountSortField, bool>();
        foreach (var field in Enum.GetValues<AccountSortField>())
        {
            data.Add(field, true);
            data.Add(field, false);
        }

        return data;
    }

    [Theory]
    [MemberData(nameof(EveryOrdering))]
    public async Task ListWithBalancesAsync_FullTie_OrdersByTheIdAscending(AccountSortField sortBy, bool ascending)
    {
        // Equal in the balances, the name and the creation time, saved one by one from the largest id to the smallest
        // (PostgreSQL orders uuids as their text), so the order of the rows on disk is not the order of the ids.
        var accounts = Enumerable.Range(0, 6).Select(_ => new Account(new Name("Igual"), new Color("#0000FF")) { CreatedAt = Utc(2026, 1, 1) });
        foreach (var account in accounts.OrderByDescending(a => a.Id.ToString(), StringComparer.Ordinal))
        {
            await using var seed = fixture.CreateContext();
            seed.Accounts.Add(account);
            await seed.SaveChangesAsync();
        }

        var items = await ListAsync(Query() with { SortBy = sortBy, Ascending = ascending });
        await using var context = fixture.CreateContext();
        var byId = await context.Accounts.OrderBy(a => a.Id).Select(a => a.Id).ToListAsync();

        Assert.Equal(byId, items.Select(i => i.Account.Id));
    }

    [Theory]
    [MemberData(nameof(EveryOrdering))]
    public async Task ListWithBalancesAsync_EveryPage_TogetherAreTheWholeListWithTheSameBalances(AccountSortField sortBy, bool ascending)
    {
        foreach (var (name, value) in new[] { ("Carteira", 10m), ("Banco", -5m), ("Poupança", 10m), ("Água", 0m), ("Banco", 30m), ("Conta", -5m), ("Cofre", 0m) })
        {
            var account = await AddAccountAsync(name);
            if (value != 0)
                await AddTransactionsAsync(account, (Day(2026, 8, 15), value), (Day(2026, 9, 5), value), (Day(2026, 9, 20), -1m));
        }
        var query = Query() with { SortBy = sortBy, Ascending = ascending };
        await using var context = fixture.CreateContext();
        var repository = new AccountRepository(context);

        var whole = (await repository.ListWithBalancesAsync(query, AllItems)).Items
            .Select(a => (a.Account.Id, a.Balance, a.MonthBalance, a.CurrentBalance, a.HasTransactions)).ToList();
        var paged = new List<(Guid, decimal, decimal, decimal, bool)>();
        var totals = new HashSet<int>();
        for (var number = 1; number <= 3; number++)
        {
            var page = await repository.ListWithBalancesAsync(query, new Page(number, 3));
            paged.AddRange(page.Items.Select(a => (a.Account.Id, a.Balance, a.MonthBalance, a.CurrentBalance, a.HasTransactions)));
            totals.Add(page.Total);
        }

        Assert.Equal(7, whole.Count);
        Assert.Equal(whole, paged);
        Assert.Equal([7], totals);
    }

    [Fact]
    public async Task ListWithBalancesAsync_WithFilters_TotalCountsOnlyTheMatchingAccounts()
    {
        foreach (var name in new[] { "A", "B", "C", "D" })
            await AddTransactionsAsync(await AddAccountAsync(name), (Day(2026, 9, 1), 10m));
        await AddTransactionsAsync(await AddAccountAsync("Negativa"), (Day(2026, 9, 1), -10m));
        await AddAccountAsync("Vazia");
        await using var context = fixture.CreateContext();

        var page = await new AccountRepository(context).ListWithBalancesAsync(
            Query() with { WithTransaction = true, BalanceSign = BalanceSign.Positive }, new Page(2, 3));

        Assert.Equal(["D"], page.Items.Select(a => a.Account.Name.Value));
        Assert.Equal(4, page.Total);
    }

    [Fact]
    public async Task ListWithBalancesAsync_PageAfterTheLast_IsEmptyWithTheTotal()
    {
        await AddAccountAsync("Carteira");
        await AddAccountAsync("Banco");
        await using var context = fixture.CreateContext();

        var page = await new AccountRepository(context).ListWithBalancesAsync(Query(), new Page(int.MaxValue, Page.MaxSize));

        Assert.Empty(page.Items);
        Assert.Equal(2, page.Total);
    }

    [Fact]
    public async Task GetExistingIdsAsync_ReturnsOnlyTheIdsThatExist()
    {
        var carteira = await AddAccountAsync("Carteira");
        await AddAccountAsync("Banco");
        await using var context = fixture.CreateContext();

        var ids = await new AccountRepository(context).GetExistingIdsAsync([carteira.Id, Guid.NewGuid()]);

        Assert.Equal(new HashSet<Guid> { carteira.Id }, ids);
    }

    [Fact]
    public async Task GetByIdAsync_RowThatBreaksARuleOfTheEntity_ReturnsItAsSaved()
    {
        var added = await AddAccountAsync("Carteira");
        var updatedAt = Utc(2026, 2, 3);
        await using (var setup = fixture.CreateContext())
            await setup.Database.ExecuteSqlAsync($"""UPDATE "Accounts" SET "Name" = '  ', "UpdatedAt" = {updatedAt} WHERE "Id" = {added.Id}""");

        await using var context = fixture.CreateContext();
        var saved = await new AccountRepository(context).GetByIdAsync(added.Id);

        Assert.NotNull(saved);
        Assert.Equal(added.Id, saved.Id);
        Assert.Equal("  ", saved.Name.Value);
        Assert.Equal(new Color("#0000FF"), saved.Color);
        Assert.Equal(added.CreatedAt, saved.CreatedAt);
        Assert.Equal(updatedAt, saved.UpdatedAt);
    }

    [Fact]
    public async Task ExistsAsync_TellsWhetherTheIdExists_WithoutReadingTheAccount()
    {
        var carteira = await AddAccountAsync("Carteira");
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);
        var repository = new AccountRepository(context);

        Assert.True(await repository.ExistsAsync(carteira.Id));
        Assert.False(await repository.ExistsAsync(Guid.NewGuid()));
        Assert.False(await repository.ExistsAsync(Guid.Empty));

        Assert.Equal(3, commands.Count);
        Assert.All(commands, command => Assert.Contains("SELECT EXISTS", command));
        Assert.Empty(context.ChangeTracker.Entries());
    }
}
