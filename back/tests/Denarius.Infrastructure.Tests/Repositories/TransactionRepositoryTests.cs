using Denarius.Application;
using Denarius.Application.Transactions.Create;
using Denarius.Application.Transactions.List;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Persistence;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Denarius.Infrastructure.Tests.Repositories;

public class TransactionRepositoryTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    public async Task InitializeAsync()
    {
        await using var context = fixture.CreateContext();
        await context.Database.ExecuteSqlRawAsync("""TRUNCATE TABLE "Transactions", "Categories", "Accounts" CASCADE""");
    }

    public Task DisposeAsync() => Task.CompletedTask;

    private static DateTime Utc(int year, int month, int day, int hour = 0, int minute = 0, int second = 0, int millisecond = 0) =>
        new(year, month, day, hour, minute, second, millisecond, DateTimeKind.Utc);

    private static DateOnly Day(int year, int month, int day) => new(year, month, day);

    private async Task<Category> AddCategoryAsync(string name = "Mercado", string color = "#FF0000")
    {
        await using var context = fixture.CreateContext();
        var category = new Category(new Name(name), new Color(color));
        context.Categories.Add(category);
        await context.SaveChangesAsync();

        return category;
    }

    private async Task<Account> AddAccountAsync(string name = "Carteira")
    {
        await using var context = fixture.CreateContext();
        var account = new Account(new Name(name), new Color("#0000FF"));
        context.Accounts.Add(account);
        await context.SaveChangesAsync();

        return account;
    }

    /// <summary>A page that fits every transaction of these tests.</summary>
    private static readonly Page AllItems = new(1, Page.MaxSize);

    private int _created;
    private Account? _defaultAccount;

    /// <summary>Adds the transactions, in an account shared by the test, with creation times that grow in the order given, across calls.</summary>
    private async Task AddAsync(Category category, params (string Description, DateOnly Date, decimal Value)[] items) =>
        await AddAsync(category, _defaultAccount ??= await AddAccountAsync(), items);

    /// <summary>Adds the transactions in the given account, with creation times that grow in the order given, across calls.</summary>
    private async Task AddAsync(Category category, Account account, params (string Description, DateOnly Date, decimal Value)[] items)
    {
        await using var context = fixture.CreateContext();

        foreach (var (description, date, value) in items)
            context.Transactions.Add(new Transaction(new Description(description), date, new Money(value), category.Id, account.Id) { CreatedAt = Utc(2026, 1, 1).AddMinutes(_created++) });

        await context.SaveChangesAsync();
    }

    private async Task<List<string>> ListDescriptionsAsync(TransactionListQuery query)
    {
        await using var context = fixture.CreateContext();
        var transactions = (await new TransactionRepository(context).ListAsync(query, AllItems)).Items;

        return transactions.Select(t => t.Description.Value).ToList();
    }

    /// <summary>The first and the last days accepted, plus one in between, with a category and an account.</summary>
    private async Task<Category> AddCalendarExtremesAsync()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("último dia", Day(9999, 12, 31), -20m),
            ("primeiro dia", Day(1, 1, 2), -10m),
            ("meio", Day(2026, 11, 30), 100m));

        return category;
    }

    [Fact]
    public async Task SaveChanges_WithTheExtremesOfTheCalendar_StoresAndReadsTheirDays()
    {
        await AddCalendarExtremesAsync();

        await using var context = fixture.CreateContext();
        var saved = await context.Transactions.AsNoTracking().OrderBy(t => t.Date).Select(t => t.Date).ToListAsync();
        // As the database itself writes them: a day, and never infinity.
        var stored = await context.Database.SqlQueryRaw<string>("""SELECT "Date"::text AS "Value" FROM "Transactions" ORDER BY "Date" """).ToListAsync();

        Assert.Equal([Day(1, 1, 2), Day(2026, 11, 30), Day(9999, 12, 31)], saved);
        Assert.Equal(["0001-01-02", "2026-11-30", "9999-12-31"], stored);
    }

    [Theory]
    [InlineData(1, 1, "primeiro dia")]
    [InlineData(9999, 12, "último dia")]
    public async Task ListAsync_WithTheMonthOfAnExtremeOfTheCalendar_FindsItsTransaction(int year, int month, string expected)
    {
        await AddCalendarExtremesAsync();

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { From = Day(year, month, 1), To = Day(year, month, 31) });

        Assert.Equal([expected], descriptions);
    }

    [Fact]
    public async Task Sums_WithTheExtremesOfTheCalendar_CountThemAsAnyOtherDay()
    {
        await AddCalendarExtremesAsync();
        var (from, to) = (Day(1, 1, 2), Day(9999, 12, 31));
        await using var context = fixture.CreateContext();
        var repository = new TransactionRepository(context);

        var byMonth = await repository.SumByMonthAsync(from, to);
        var byCategory = await repository.SumExpensesByCategoryAsync(from, to);
        var byDay = await repository.SumExpensesByDayAsync(from, to);
        var withCategory = await repository.GetWithCategoryAsync(from, to);
        var duplicates = await repository.ListForDuplicateCheckAsync([_defaultAccount!.Id], from, to, [-10m, -20m]);

        Assert.Equal([(1, 1, 0m, 10m), (2026, 11, 100m, 0m), (9999, 12, 0m, 20m)], byMonth.OrderBy(m => m.Year));
        Assert.Equal(30m, Assert.Single(byCategory).Expense);
        Assert.Equal([(from, 10m), (to, 20m)], byDay.OrderBy(e => e.Date));
        Assert.Equal([from, Day(2026, 11, 30), to], withCategory.Select(t => t.Transaction.Date).Order());
        Assert.Equal([from, to], duplicates.Select(t => t.Date).Order());
    }

    [Theory]
    [InlineData(false, new[] { "Registrada às 09:00", "Registrada às 18:00" })]
    [InlineData(true, new[] { "Registrada às 18:00", "Registrada às 09:00" })]
    public async Task CreateUseCase_TwoTransactionsOfTheSameDay_OrdersThemByTheCreationAndNotByTheTimeSent(bool ascending, string[] expected)
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        await using var context = fixture.CreateContext();
        var services = new ServiceCollection().AddApplication();
        services.AddScoped<ITransactionRepository>(_ => new TransactionRepository(context));
        services.AddScoped<ICategoryRepository>(_ => new CategoryRepository(context));
        services.AddScoped<IAccountRepository>(_ => new AccountRepository(context));
        services.AddScoped<IUnitOfWork>(_ => new UnitOfWork(context));
        await using var provider = services.BuildServiceProvider();
        await using var scope = provider.CreateAsyncScope();
        var useCase = scope.ServiceProvider.GetRequiredService<ICreateTransactionUseCase>();
        foreach (var (description, hour) in new[] { ("Registrada às 18:00", 18), ("Registrada às 09:00", 9) })
            await useCase.Execute(new CreateTransactionInput(description, new DateTimeOffset(2026, 11, 30, hour, 0, 0, TimeSpan.Zero), -10m, category.Id, account.Id));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.Date, Ascending = ascending });

        Assert.Equal(expected, descriptions);
    }

    [Theory]
    [InlineData("farmacia sao", "Farmácia São João")]
    [InlineData("FARMÁCIA", "Farmácia São João")]
    [InlineData("são joão", "Farmácia São João")]
    [InlineData("farma", "Farmácia São João")]
    [InlineData("padariá", "Padaria")]
    [InlineData("acai", "Açaí")]
    [InlineData("AÇAÍ", "Açaí")]
    [InlineData("açaí", "Açaí")]
    public async Task ListAsync_WithDescription_IgnoresCaseAndAccents(string search, string expected)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Farmácia São João", Day(2026, 3, 1), -10m),
            ("Padaria", Day(2026, 3, 2), -10m),
            ("Mercado", Day(2026, 3, 3), -10m),
            ("Açaí", Day(2026, 3, 4), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { Description = search });

        Assert.Equal([expected], descriptions);
    }

    [Fact]
    public async Task ListAsync_WithDescriptionMatchingNothing_ReturnsEmpty()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("Mercado", Day(2026, 3, 1), -10m));

        Assert.Empty(await ListDescriptionsAsync(new TransactionListQuery { Description = "Lazer" }));
    }

    [Theory]
    [InlineData("%", "Desconto 50%")]
    [InlineData("_", "a_b")]
    [InlineData("\\", "caminho\\arquivo")]
    [InlineData("a_b", "a_b")]
    public async Task ListAsync_WithWildcardCharacters_TreatsThemAsText(string search, string expected)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Desconto 50%", Day(2026, 3, 1), -10m),
            ("a_b", Day(2026, 3, 2), -10m),
            ("caminho\\arquivo", Day(2026, 3, 3), -10m),
            ("Padaria", Day(2026, 3, 4), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { Description = search });

        Assert.Equal([expected], descriptions);
    }

    [Fact]
    public async Task ListAsync_WithMonth_KeepsFromTheStartOfItsFirstDayToTheEndOfItsLastOne()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("fim de fevereiro", Day(2026, 2, 28), -10m),
            ("início de março", Day(2026, 3, 1), -10m),
            ("meio de março", Day(2026, 3, 15), -10m),
            ("fim de março", Day(2026, 3, 31), -10m),
            ("início de abril", Day(2026, 4, 1), -10m));

        var march = await ListDescriptionsAsync(new TransactionListQuery { From = new DateOnly(2026, 3, 1), To = new DateOnly(2026, 3, 31) });
        var february = await ListDescriptionsAsync(new TransactionListQuery { From = new DateOnly(2026, 2, 1), To = new DateOnly(2026, 2, 28) });

        Assert.Equal(["fim de março", "meio de março", "início de março"], march);
        Assert.Equal(["fim de fevereiro"], february);
    }

    [Theory]
    [InlineData(TransactionKind.All, new[] { "Salário", "Cinema" })]
    [InlineData(TransactionKind.In, new[] { "Salário" })]
    [InlineData(TransactionKind.Out, new[] { "Cinema" })]
    public async Task ListAsync_WithType_KeepsOnlyTransactionsOfThatType(TransactionKind type, string[] expected)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("Salário", Day(2026, 8, 5), 1000m), ("Cinema", Day(2026, 8, 1), -100m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { Type = type });

        Assert.Equal(expected, descriptions);
    }

    [Fact]
    public async Task ListAsync_WithCategory_KeepsOnlyTransactionsOfThatCategory()
    {
        var leisure = await AddCategoryAsync("Lazer");
        var market = await AddCategoryAsync("Mercado");
        await AddAsync(leisure, ("Cinema", Day(2026, 8, 1), -100m));
        await AddAsync(market, ("Feira", Day(2026, 8, 2), -80m));
        await AddAsync(leisure, ("Show", Day(2026, 8, 3), -200m));
        await using var context = fixture.CreateContext();
        var repository = new TransactionRepository(context);

        var transactions = (await repository.ListAsync(new TransactionListQuery { CategoryId = leisure.Id }, AllItems)).Items.ToList();

        Assert.Equal(["Show", "Cinema"], transactions.Select(t => t.Description.Value));
        Assert.All(transactions, t => Assert.Equal(leisure.Id, t.CategoryId));
        Assert.Empty((await repository.ListAsync(new TransactionListQuery { CategoryId = Guid.NewGuid() }, AllItems)).Items);
    }

    [Fact]
    public async Task ListAsync_WithAccount_KeepsOnlyTransactionsOfThatAccount()
    {
        var category = await AddCategoryAsync();
        var wallet = await AddAccountAsync("Carteira");
        var bank = await AddAccountAsync("Banco");
        await AddAsync(category, wallet, ("Cinema", Day(2026, 8, 1), -100m));
        await AddAsync(category, bank, ("Feira", Day(2026, 8, 2), -80m));
        await AddAsync(category, wallet, ("Show", Day(2026, 8, 3), -200m));
        await using var context = fixture.CreateContext();
        var repository = new TransactionRepository(context);

        var transactions = (await repository.ListAsync(new TransactionListQuery { AccountId = wallet.Id }, AllItems)).Items.ToList();

        Assert.Equal(["Show", "Cinema"], transactions.Select(t => t.Description.Value));
        Assert.All(transactions, t => Assert.Equal(wallet.Id, t.AccountId));
        Assert.Empty((await repository.ListAsync(new TransactionListQuery { AccountId = Guid.NewGuid() }, AllItems)).Items);
    }

    [Fact]
    public async Task ListAsync_WithAccountAndOtherFilters_KeepsOnlyTransactionsMatchingAllOfThem()
    {
        var market = await AddCategoryAsync("Mercado");
        var leisure = await AddCategoryAsync("Lazer");
        var wallet = await AddAccountAsync("Carteira");
        var bank = await AddAccountAsync("Banco");
        await AddAsync(market, wallet, ("Feira", Day(2026, 8, 2), -80m), ("Feira antiga", Day(2026, 7, 2), -80m));
        await AddAsync(market, bank, ("Feira no banco", Day(2026, 8, 3), -80m));
        await AddAsync(leisure, wallet, ("Feira de livros", Day(2026, 8, 4), -30m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery
        {
            AccountId = wallet.Id,
            CategoryId = market.Id,
            From = new DateOnly(2026, 8, 1),
            To = new DateOnly(2026, 8, 31)
        });

        Assert.Equal(["Feira"], descriptions);
    }

    [Fact]
    public async Task ExistsByAccountIdAsync_WithTransactionsOfAnyDate_ReturnsTrueOnlyForThatAccount()
    {
        var category = await AddCategoryAsync();
        var used = await AddAccountAsync("Usada");
        var unused = await AddAccountAsync("Sem uso");
        await AddAsync(category, used, ("Antiga", Day(2020, 1, 1), -10m), ("Futura", Day(2030, 1, 1), 10m));
        await using var context = fixture.CreateContext();
        var repository = new TransactionRepository(context);

        Assert.True(await repository.ExistsByAccountIdAsync(used.Id));
        Assert.False(await repository.ExistsByAccountIdAsync(unused.Id));
        Assert.False(await repository.ExistsByAccountIdAsync(Guid.NewGuid()));
    }

    [Fact]
    public async Task Add_WithAnAccountThatDoesNotExist_IsRejectedByTheDatabase()
    {
        var category = await AddCategoryAsync();
        await using var context = fixture.CreateContext();
        context.Transactions.Add(new Transaction(new Description("Órfã"), Day(2026, 8, 1), new Money(-10m), category.Id, Guid.NewGuid()));

        await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync());
    }

    [Fact]
    public async Task DeleteAccount_WithTransactions_IsRejectedByTheDatabase()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        await AddAsync(category, account, ("Feira", Day(2026, 8, 1), -10m));
        await using var context = fixture.CreateContext();
        context.Accounts.Remove(await context.Accounts.SingleAsync(a => a.Id == account.Id));

        await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync());
    }

    [Fact]
    public async Task ListAsync_WithCombinedFilters_KeepsOnlyTransactionsMatchingAllOfThem()
    {
        var market = await AddCategoryAsync("Mercado");
        var leisure = await AddCategoryAsync("Lazer");
        await AddAsync(market,
            ("Farmácia Centro", Day(2026, 3, 5), -50m),
            ("Farmácia Norte", Day(2026, 4, 5), -50m),
            ("Farmácia Sul", Day(2026, 3, 6), 50m),
            ("Mercado", Day(2026, 3, 8), -50m));
        await AddAsync(leisure, ("Farmácia Leste", Day(2026, 3, 7), -50m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery
        {
            Description = "farmacia",
            From = new DateOnly(2026, 3, 1),
            To = new DateOnly(2026, 3, 31),
            Type = TransactionKind.Out,
            CategoryId = market.Id
        });

        Assert.Equal(["Farmácia Centro"], descriptions);
    }

    [Fact]
    public async Task ListAsync_WithoutFilters_ReturnsEverythingFromTheMostRecentDateToTheOldest()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("A", Day(2026, 3, 10), -10m),
            ("B", Day(2026, 3, 10), -10m),
            ("C", Day(2026, 3, 5), -10m),
            ("D", Day(2026, 3, 20), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery());

        Assert.Equal(["D", "B", "A", "C"], descriptions);
    }

    [Fact]
    public async Task ListAsync_OrderByDateAscending_OrdersTiesByCreationInTheSameDirection()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("A", Day(2026, 3, 10), -10m),
            ("B", Day(2026, 3, 10), -10m),
            ("C", Day(2026, 3, 5), -10m),
            ("D", Day(2026, 3, 20), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.Date, Ascending = true });

        Assert.Equal(["C", "A", "B", "D"], descriptions);
    }

    [Theory]
    [InlineData(true, new[] { "Aluguel", "Farmácia", "Salário" })]
    [InlineData(false, new[] { "Salário", "Farmácia", "Aluguel" })]
    public async Task ListAsync_OrderByValue_OrdersBySignedValue(bool ascending, string[] expected)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Farmácia", Day(2026, 8, 1), -20m),
            ("Salário", Day(2026, 8, 2), 3000m),
            ("Aluguel", Day(2026, 8, 3), -1500m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.Value, Ascending = ascending });

        Assert.Equal(expected, descriptions);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ListAsync_OrderByValueWithTies_OrdersTheTiesByMostRecentDateThenCreation(bool ascending)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("P", Day(2026, 3, 1), 10m),
            ("S", Day(2026, 3, 2), 10m),
            ("Q", Day(2026, 3, 3), 10m),
            ("R", Day(2026, 3, 3), 10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.Value, Ascending = ascending });

        Assert.Equal(["R", "Q", "S", "P"], descriptions);
    }

    [Fact]
    public async Task ListAsync_WithMonth_ReturnsOnlyTransactionsWithinTheMonth()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Início do mês", Day(2026, 8, 1), 100m),
            ("Fim do mês", Day(2026, 8, 31), 50m),
            ("Mês seguinte", Day(2026, 9, 1), 500m),
            ("Mês anterior", Day(2026, 7, 31), 300m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { From = new DateOnly(2026, 8, 1), To = new DateOnly(2026, 8, 31) });

        Assert.Equal(["Fim do mês", "Início do mês"], descriptions);
    }

    [Fact]
    public async Task ListAsync_WithCombinedFilters_ReturnsOnlyTheTransactionMatchingAllOfThem()
    {
        var leisure = await AddCategoryAsync("Lazer");
        var market = await AddCategoryAsync("Mercado");
        await AddAsync(leisure,
            ("Cinema", Day(2026, 8, 10), -100m),
            ("Cinema reembolso", Day(2026, 8, 11), 100m),
            ("Cinema", Day(2026, 9, 10), -100m));
        await AddAsync(market, ("Cinema", Day(2026, 8, 12), -100m));
        await AddAsync(leisure, ("Show", Day(2026, 8, 13), -200m));
        await using var context = fixture.CreateContext();

        var transactions = (await new TransactionRepository(context).ListAsync(new TransactionListQuery
        {
            Description = "cinema",
            From = new DateOnly(2026, 8, 1),
            To = new DateOnly(2026, 8, 31),
            Type = TransactionKind.Out,
            CategoryId = leisure.Id
        }, AllItems)).Items;

        var single = Assert.Single(transactions);
        Assert.Equal(Day(2026, 8, 10), single.Date);
        Assert.Equal(leisure.Id, single.CategoryId);
    }

    [Theory]
    [InlineData(true, new[] { "Aluguel", "Farmácia", "Mercado" })]
    [InlineData(false, new[] { "Mercado", "Farmácia", "Aluguel" })]
    public async Task ListAsync_OrderByDescription_OrdersAlphabetically(bool ascending, string[] expected)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Farmácia", Day(2026, 8, 1), -20m),
            ("Mercado", Day(2026, 8, 2), -80m),
            ("Aluguel", Day(2026, 8, 3), -1500m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.Description, Ascending = ascending });

        Assert.Equal(expected, descriptions);
    }

    [Theory]
    [InlineData(true, new[] { "Cinema", "Feira", "Salário" })]
    [InlineData(false, new[] { "Salário", "Feira", "Cinema" })]
    public async Task ListAsync_OrderByCategoryName_OrdersByTheCategoryName(bool ascending, string[] expected)
    {
        var leisure = await AddCategoryAsync("Lazer");
        var market = await AddCategoryAsync("Mercado");
        var work = await AddCategoryAsync("Trabalho");
        await AddAsync(work, ("Salário", Day(2026, 8, 1), 3000m));
        await AddAsync(leisure, ("Cinema", Day(2026, 8, 2), -100m));
        await AddAsync(market, ("Feira", Day(2026, 8, 3), -80m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.CategoryName, Ascending = ascending });

        Assert.Equal(expected, descriptions);
    }

    [Theory]
    [InlineData(false, new[] { "Lançada por último", "Lançada primeiro" })]
    [InlineData(true, new[] { "Lançada primeiro", "Lançada por último" })]
    public async Task ListAsync_OrderByDateWithTies_OrdersTheTiesByCreationInTheSameDirection(bool ascending, string[] expected)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Lançada primeiro", Day(2026, 8, 1), 10m),
            ("Lançada por último", Day(2026, 8, 1), 10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.Date, Ascending = ascending });

        Assert.Equal(expected, descriptions);
    }

    [Fact]
    public async Task ListAsync_OrderByAnotherFieldWithTies_OrdersTheTiesByMostRecentDateThenCreation()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Mercado", Day(2026, 8, 2), -30m),
            ("Mercado", Day(2026, 8, 1), -10m),
            ("Mercado", Day(2026, 8, 1), -20m));
        await using var context = fixture.CreateContext();

        var transactions = (await new TransactionRepository(context).ListAsync(new TransactionListQuery { SortBy = TransactionSortField.Description, Ascending = true }, AllItems)).Items;

        Assert.Equal([-30m, -20m, -10m], transactions.Select(t => t.Value.Amount));
    }

    [Fact]
    public async Task ListAsync_RunsTheFiltersAndTheOrderingInTheDatabase()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("Farmácia", Day(2026, 3, 1), -10m), ("Mercado", Day(2026, 4, 1), -10m));
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);

        var transactions = (await new TransactionRepository(context).ListAsync(new TransactionListQuery
        {
            Description = "farmacia",
            From = new DateOnly(2026, 3, 1),
            To = new DateOnly(2026, 3, 31),
            Type = TransactionKind.Out,
            CategoryId = category.Id,
            SortBy = TransactionSortField.Value
        }, AllItems)).Items;

        Assert.Single(transactions);
        Assert.Equal(2, commands.Count);
        Assert.DoesNotContain("farmacia", commands[0], StringComparison.OrdinalIgnoreCase);
        var command = commands[1];
        Assert.Contains("WHERE", command);
        Assert.Contains("ORDER BY", command);
        Assert.Contains("unaccent", command, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("farmacia", command, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData(true, new[] { "agua", "Agua", "água", "Água", "Banana" })]
    [InlineData(false, new[] { "Banana", "Água", "água", "Agua", "agua" })]
    public async Task ListAsync_OrderByDescription_FollowsThePortugueseAlphabeticalOrder(bool ascending, string[] expected)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Banana", Day(2026, 3, 1), -10m),
            ("Água", Day(2026, 3, 2), -10m),
            ("agua", Day(2026, 3, 3), -10m),
            ("água", Day(2026, 3, 4), -10m),
            ("Agua", Day(2026, 3, 5), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.Description, Ascending = ascending });

        Assert.Equal(expected, descriptions);
    }

    [Fact]
    public async Task ListAsync_OrderByDescription_PutsSpacesAndHyphensBeforeLettersAndDigitsBeforeLetters()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Aguardente", Day(2026, 3, 1), -10m),
            ("Água-viva", Day(2026, 3, 2), -10m),
            ("Agua 2", Day(2026, 3, 3), -10m),
            ("Água de coco", Day(2026, 3, 4), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.Description, Ascending = true });

        Assert.Equal(["Agua 2", "Água de coco", "Água-viva", "Aguardente"], descriptions);
    }

    [Theory]
    [InlineData(true, new[] { "agua", "Banana", "caju" })]
    [InlineData(false, new[] { "caju", "Banana", "agua" })]
    public async Task ListAsync_OrderByDescription_IgnoresCaseInBothDirections(bool ascending, string[] expected)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("caju", Day(2026, 3, 1), -10m),
            ("Banana", Day(2026, 3, 2), -10m),
            ("agua", Day(2026, 3, 3), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.Description, Ascending = ascending });

        Assert.Equal(expected, descriptions);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ListAsync_OrderByDescriptionWithEqualDescriptions_OrdersTheTiesByMostRecentDateThenCreation(bool ascending)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("Mercado", Day(2026, 3, 1), 1m),
            ("Mercado", Day(2026, 3, 2), 2m),
            ("Mercado", Day(2026, 3, 2), 3m));
        await using var context = fixture.CreateContext();

        var transactions = (await new TransactionRepository(context).ListAsync(new TransactionListQuery { SortBy = TransactionSortField.Description, Ascending = ascending }, AllItems)).Items;

        Assert.Equal([3m, 2m, 1m], transactions.Select(t => t.Value.Amount));
    }

    [Theory]
    [InlineData(true, new[] { "da Abacaxi", "da agua", "da Maçã" })]
    [InlineData(false, new[] { "da Maçã", "da agua", "da Abacaxi" })]
    public async Task ListAsync_OrderByCategoryName_UsesTheCurrentNameOfTheCategory(bool ascending, string[] expected)
    {
        var renamed = await AddCategoryAsync("Zebra");
        var apple = await AddCategoryAsync("Maçã");
        var water = await AddCategoryAsync("Água");
        await AddAsync(renamed, ("da Abacaxi", Day(2026, 3, 1), -10m));
        await AddAsync(apple, ("da Maçã", Day(2026, 3, 2), -10m));
        await AddAsync(water, ("da agua", Day(2026, 3, 3), -10m));
        await using (var context = fixture.CreateContext())
            await context.Database.ExecuteSqlInterpolatedAsync($"""UPDATE "Categories" SET "Name" = 'Abacaxi' WHERE "Id" = {renamed.Id}""");

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.CategoryName, Ascending = ascending });

        Assert.Equal(expected, descriptions);
    }

    [Fact]
    public async Task ListAsync_OrderByCategoryNameWithTheSameCategory_OrdersTheTiesByMostRecentDateThenCreation()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("A", Day(2026, 3, 1), -10m),
            ("B", Day(2026, 3, 2), -10m),
            ("C", Day(2026, 3, 2), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.CategoryName, Ascending = true });

        Assert.Equal(["C", "B", "A"], descriptions);
    }

    [Theory]
    [InlineData(true, new[] { "C", "B", "A" })]
    [InlineData(false, new[] { "A", "B", "C" })]
    public async Task ListAsync_OrderByAccountName_OrdersByTheAccountNameInThePortugueseAlphabeticalOrder(bool ascending, string[] expected)
    {
        var category = await AddCategoryAsync();
        var bank = await AddAccountAsync("Nubank");
        var wallet = await AddAccountAsync("carteira");
        var water = await AddAccountAsync("Água Viva");
        await AddAsync(category, bank, ("A", Day(2026, 8, 1), -10m));
        await AddAsync(category, wallet, ("B", Day(2026, 8, 2), -10m));
        await AddAsync(category, water, ("C", Day(2026, 8, 3), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.AccountName, Ascending = ascending });

        Assert.Equal(expected, descriptions);
    }

    [Theory]
    [InlineData(true, new[] { "C", "B", "A" })]
    [InlineData(false, new[] { "A", "B", "C" })]
    public async Task ListAsync_OrderByAccountName_UsesTheCurrentNameOfTheAccount(bool ascending, string[] expected)
    {
        var category = await AddCategoryAsync();
        var renamed = await AddAccountAsync("Zebra");
        var apple = await AddAccountAsync("Maçã");
        var water = await AddAccountAsync("Água");
        await AddAsync(category, renamed, ("C", Day(2026, 3, 1), -10m));
        await AddAsync(category, apple, ("A", Day(2026, 3, 2), -10m));
        await AddAsync(category, water, ("B", Day(2026, 3, 3), -10m));
        await using (var context = fixture.CreateContext())
            await context.Database.ExecuteSqlInterpolatedAsync($"""UPDATE "Accounts" SET "Name" = 'Abacaxi' WHERE "Id" = {renamed.Id}""");

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.AccountName, Ascending = ascending });

        Assert.Equal(expected, descriptions);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ListAsync_OrderByAccountNameWithTheSameAccount_OrdersTheTiesByMostRecentDateThenCreation(bool ascending)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("B", Day(2026, 3, 1), -10m),
            ("C", Day(2026, 3, 2), -10m),
            ("A", Day(2026, 3, 2), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.AccountName, Ascending = ascending });

        Assert.Equal(["A", "C", "B"], descriptions);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ListAsync_OrderByAccountNameWithAccountsOfTheSameName_OrdersTheTiesByMostRecentDateThenCreation(bool ascending)
    {
        var category = await AddCategoryAsync();
        var first = await AddAccountAsync("Carteira");
        var second = await AddAccountAsync("Carteira");
        await AddAsync(category, first, ("B", Day(2026, 3, 1), -10m), ("D", Day(2026, 3, 2), -10m));
        await AddAsync(category, second, ("A", Day(2026, 3, 2), -10m), ("C", Day(2026, 3, 3), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.AccountName, Ascending = ascending });

        Assert.Equal(["C", "A", "D", "B"], descriptions);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ListAsync_OrderByAccountNameFilteredByAnAccount_FollowsTheTieBreakers(bool ascending)
    {
        var category = await AddCategoryAsync();
        var wallet = await AddAccountAsync("Carteira");
        var bank = await AddAccountAsync("Banco");
        await AddAsync(category, wallet, ("B", Day(2026, 3, 1), -10m), ("C", Day(2026, 3, 3), -10m), ("A", Day(2026, 3, 3), -10m));
        await AddAsync(category, bank, ("X", Day(2026, 3, 9), -10m));

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionSortField.AccountName, Ascending = ascending, AccountId = wallet.Id });

        Assert.Equal(["A", "C", "B"], descriptions);
    }

    [Fact]
    public async Task ListAsync_JoinsTheAccountsOnlyWhenOrderingByAccountName()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("Mercado", Day(2026, 3, 1), -10m));

        async Task<string> CommandAsync(TransactionSortField sortBy)
        {
            var commands = new List<string>();
            await using var context = fixture.CreateContext(commands.Add);
            await new TransactionRepository(context).ListAsync(new TransactionListQuery { SortBy = sortBy }, AllItems);

            // The count, then the page.
            Assert.Equal(2, commands.Count);
            return commands[1];
        }

        var byAccountName = await CommandAsync(TransactionSortField.AccountName);
        var byCategoryName = await CommandAsync(TransactionSortField.CategoryName);
        var byDescription = await CommandAsync(TransactionSortField.Description);
        var byDate = await CommandAsync(TransactionSortField.Date);

        Assert.Contains("JOIN \"Accounts\"", byAccountName);
        Assert.Contains("COLLATE pt_br_icu", byAccountName);
        Assert.DoesNotContain("Categories", byAccountName);
        Assert.DoesNotContain("Accounts", byCategoryName);
        Assert.DoesNotContain("Accounts", byDescription);
        Assert.DoesNotContain("Accounts", byDate);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ListAsync_OrderByAccountNameWithFilters_TotalCountsOnlyTheMatchingTransactions(bool ascending)
    {
        var market = await AddCategoryAsync("Mercado");
        var leisure = await AddCategoryAsync("Lazer");
        var wallet = await AddAccountAsync("Carteira");
        var bank = await AddAccountAsync("Banco");
        await AddAsync(market, wallet, ("Feira 1", Day(2026, 3, 1), -50m), ("Feira 2", Day(2026, 3, 2), -50m), ("Feira 3", Day(2026, 3, 3), -50m),
            ("Feira 4", Day(2026, 4, 1), -50m), ("Venda", Day(2026, 3, 4), 50m));
        await AddAsync(market, bank, ("Feira 6", Day(2026, 3, 6), -50m));
        await AddAsync(leisure, wallet, ("Feira 5", Day(2026, 3, 5), -50m));
        await using var context = fixture.CreateContext();
        var query = new TransactionListQuery
        {
            Description = "feira",
            From = new DateOnly(2026, 3, 1),
            To = new DateOnly(2026, 3, 31),
            Type = TransactionKind.Out,
            CategoryId = market.Id,
            AccountId = wallet.Id,
            SortBy = TransactionSortField.AccountName,
            Ascending = ascending
        };

        var page = await new TransactionRepository(context).ListAsync(query, new Page(2, 2));

        Assert.Equal(["Feira 1"], page.Items.Select(t => t.Description.Value));
        Assert.Equal(3, page.Total);
    }

    [Fact]
    public async Task ListAsync_JoinsTheCategoriesOnlyWhenOrderingByCategoryName()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("Mercado", Day(2026, 3, 1), -10m));

        async Task<string> CommandAsync(TransactionSortField sortBy)
        {
            var commands = new List<string>();
            await using var context = fixture.CreateContext(commands.Add);
            await new TransactionRepository(context).ListAsync(new TransactionListQuery { SortBy = sortBy }, AllItems);

            // The count, then the page.
            Assert.Equal(2, commands.Count);
            return commands[1];
        }

        var byCategoryName = await CommandAsync(TransactionSortField.CategoryName);
        var byDescription = await CommandAsync(TransactionSortField.Description);
        var byDate = await CommandAsync(TransactionSortField.Date);

        Assert.Contains("JOIN \"Categories\"", byCategoryName);
        Assert.Contains("COLLATE pt_br_icu", byCategoryName);
        Assert.DoesNotContain("Categories", byDescription);
        Assert.Contains("COLLATE pt_br_icu", byDescription);
        Assert.DoesNotContain("Categories", byDate);
        Assert.DoesNotContain("COLLATE", byDate);
    }

    public static TheoryData<TransactionSortField, bool> EveryOrdering()
    {
        var data = new TheoryData<TransactionSortField, bool>();
        foreach (var field in Enum.GetValues<TransactionSortField>())
        {
            data.Add(field, true);
            data.Add(field, false);
        }

        return data;
    }

    [Theory]
    [MemberData(nameof(EveryOrdering))]
    public async Task ListAsync_FullTie_OrdersByTheIdAscending(TransactionSortField sortBy, bool ascending)
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        // Equal in every field the lists sort or break ties by, the creation time included, saved one by one from the
        // largest id to the smallest (PostgreSQL orders uuids as their text), so the order on disk is not the order of the ids.
        var transactions = Enumerable.Range(0, 6).Select(_ => new Transaction(new Description("Igual"), Day(2026, 3, 1), new Money(-10m), category.Id, account.Id) { CreatedAt = Utc(2026, 1, 1) });
        foreach (var transaction in transactions.OrderByDescending(t => t.Id.ToString(), StringComparer.Ordinal))
        {
            await using var seed = fixture.CreateContext();
            seed.Transactions.Add(transaction);
            await seed.SaveChangesAsync();
        }

        await using var context = fixture.CreateContext();
        var page = await new TransactionRepository(context).ListAsync(new TransactionListQuery { SortBy = sortBy, Ascending = ascending }, AllItems);
        var byId = await context.Transactions.OrderBy(t => t.Id).Select(t => t.Id).ToListAsync();

        Assert.Equal(byId, page.Items.Select(t => t.Id));
    }

    [Theory]
    [MemberData(nameof(EveryOrdering))]
    public async Task ListAsync_EveryPage_TogetherAreTheWholeListInTheSameOrder(TransactionSortField sortBy, bool ascending)
    {
        var market = await AddCategoryAsync("Mercado");
        var leisure = await AddCategoryAsync("Lazer");
        await AddAsync(market,
            ("Feira", Day(2026, 3, 1), -50m), ("Feira", Day(2026, 3, 1), -50m), ("Depósito", Day(2026, 3, 2), -5m),
            ("Salário", Day(2026, 3, 5), 3000m), ("Padaria", Day(2026, 3, 2), -5m), ("feira", Day(2026, 3, 1), -50m));
        await AddAsync(leisure,
            ("Cinema", Day(2026, 3, 1), -40m), ("Depósito", Day(2026, 3, 9), -40m), ("Água", Day(2026, 3, 1), -5m),
            ("Show", Day(2026, 4, 1), -100m), ("Cinema", Day(2026, 3, 1), -40m));
        var query = new TransactionListQuery { SortBy = sortBy, Ascending = ascending };
        await using var context = fixture.CreateContext();
        var repository = new TransactionRepository(context);

        var whole = (await repository.ListAsync(query, AllItems)).Items.Select(t => t.Id).ToList();
        var paged = new List<Guid>();
        var totals = new HashSet<int>();
        for (var number = 1; number <= 4; number++)
        {
            var page = await repository.ListAsync(query, new Page(number, 3));
            paged.AddRange(page.Items.Select(t => t.Id));
            totals.Add(page.Total);
        }

        Assert.Equal(11, whole.Count);
        Assert.Equal(whole, paged);
        Assert.Equal([11], totals);
    }

    [Fact]
    public async Task ListAsync_WithFilters_TotalCountsOnlyTheMatchingTransactions()
    {
        var market = await AddCategoryAsync("Mercado");
        var leisure = await AddCategoryAsync("Lazer");
        await AddAsync(market, ("Feira 1", Day(2026, 3, 1), -50m), ("Feira 2", Day(2026, 3, 2), -50m), ("Feira 3", Day(2026, 3, 3), -50m),
            ("Feira 4", Day(2026, 4, 1), -50m), ("Venda", Day(2026, 3, 4), 50m));
        await AddAsync(leisure, ("Feira 5", Day(2026, 3, 5), -50m));
        await using var context = fixture.CreateContext();

        var page = await new TransactionRepository(context).ListAsync(new TransactionListQuery
        {
            Description = "feira",
            From = new DateOnly(2026, 3, 1),
            To = new DateOnly(2026, 3, 31),
            Type = TransactionKind.Out,
            CategoryId = market.Id
        }, new Page(2, 2));

        Assert.Equal(["Feira 1"], page.Items.Select(t => t.Description.Value));
        Assert.Equal(3, page.Total);
    }

    [Fact]
    public async Task ListAsync_PageAfterTheLast_IsEmptyWithTheTotal()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("A", Day(2026, 3, 1), -1m), ("B", Day(2026, 3, 2), -1m));
        await using var context = fixture.CreateContext();

        var page = await new TransactionRepository(context).ListAsync(new TransactionListQuery(), new Page(int.MaxValue, Page.MaxSize));

        Assert.Empty(page.Items);
        Assert.Equal(2, page.Total);
    }

    [Theory]
    [InlineData(DateTimeKind.Unspecified)]
    [InlineData(DateTimeKind.Utc)]
    [InlineData(DateTimeKind.Local)]
    public async Task UseCase_WithDateRefOfAnyKind_ListsTheSameMonth(DateTimeKind kind)
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("fim de fevereiro", Day(2026, 2, 28), -10m),
            ("início de março", Day(2026, 3, 1), -10m),
            ("fim de março", Day(2026, 3, 31), -10m),
            ("início de abril", Day(2026, 4, 1), -10m));
        await using var context = fixture.CreateContext();
        var services = new ServiceCollection().AddApplication();
        services.AddScoped<ITransactionRepository>(_ => new TransactionRepository(context));
        await using var provider = services.BuildServiceProvider();
        await using var scope = provider.CreateAsyncScope();
        var useCase = scope.ServiceProvider.GetRequiredService<IListTransactionsUseCase>();
        var dateRef = DateTime.SpecifyKind(new DateTime(2026, 3, 15, 12, 0, 0), kind);

        var output = await useCase.Execute(new ListTransactionsInput { DateRef = dateRef });

        Assert.Equal(["fim de março", "início de março"], output.Items.Select(t => t.Description));
    }

    [Fact]
    public async Task GetWithCategoryAsync_ReturnsEachTransactionOfTheRangeWithItsCategoryNameAndColor()
    {
        var mercado = await AddCategoryAsync("Mercado", "#FF0000");
        var lazer = await AddCategoryAsync("Lazer", "#00ff00");
        await AddAsync(mercado, ("Feira", Day(2026, 9, 3), -50m), ("Padaria", Day(2026, 9, 4), -10m));
        await AddAsync(lazer, ("Cinema", Day(2026, 9, 5), -40m));

        await using var context = fixture.CreateContext();
        var items = await new TransactionRepository(context).GetWithCategoryAsync(new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 30));

        Assert.Equal(
            [("Cinema", "Lazer", "#00FF00"), ("Feira", "Mercado", "#FF0000"), ("Padaria", "Mercado", "#FF0000")],
            items.Select(i => (i.Transaction.Description.Value, i.Category.Name.Value, i.Category.Color.HexCode)).OrderBy(i => i.Item1));
    }

    [Fact]
    public async Task GetWithCategoryAsync_ReadsOnlyTheRangeWithBothDaysIncluded()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("fim de agosto", Day(2026, 8, 31), -10m),
            ("início de setembro", Day(2026, 9, 1), -10m),
            ("fim de setembro", Day(2026, 9, 30), -10m),
            ("início de outubro", Day(2026, 10, 1), -10m));

        await using var context = fixture.CreateContext();
        var items = await new TransactionRepository(context).GetWithCategoryAsync(new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 30));

        Assert.Equal(["fim de setembro", "início de setembro"], items.Select(i => i.Transaction.Description.Value).OrderBy(d => d));
    }

    [Fact]
    public async Task GetWithCategoryAsync_AfterTheCategoryChangesColor_ReturnsTheCurrentColor()
    {
        var category = await AddCategoryAsync("Mercado", "#FF0000");
        await AddAsync(category, ("Feira", Day(2026, 9, 3), -50m));
        await using (var context = fixture.CreateContext())
        {
            var stored = await context.Categories.SingleAsync(c => c.Id == category.Id);
            stored.Update(new Name("Mercado"), new Color("#0000FF"));
            await context.SaveChangesAsync();
        }

        await using var readContext = fixture.CreateContext();
        var items = await new TransactionRepository(readContext).GetWithCategoryAsync(new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 30));

        Assert.Equal("#0000FF", Assert.Single(items).Category.Color.HexCode);
    }

    private static async Task<List<string>> ListForDuplicateCheckAsync(DenariusDbContext context, IReadOnlyCollection<Guid> accountIds, DateOnly from, DateOnly to, IReadOnlyCollection<decimal> values) =>
        (await new TransactionRepository(context).ListForDuplicateCheckAsync(accountIds, from, to, values)).Select(t => t.Description.Value).ToList();

    /// <summary>Two transactions on the first and on the last day of the month, and one on each day next to them.</summary>
    private async Task AddMonthEdgesAsync(int year, int month)
    {
        var first = Day(year, month, 1);
        var last = Day(year, month, DateTime.DaysInMonth(year, month));
        var category = await AddCategoryAsync();

        await AddAsync(category,
            ("véspera", first.AddDays(-1), -1000m),
            ("primeiro dia", first, -1m),
            ("outra do primeiro dia", first, -2m),
            ("último dia", last, -4m),
            ("outra do último dia", last, -8m));

        // The calendar has no day after 9999-12-31.
        if (last < DateOnly.MaxValue)
            await AddAsync(category, ("dia seguinte", last.AddDays(1), -2000m));
    }

    [Theory]
    [InlineData(2026, 9)]
    [InlineData(9999, 12)]
    public async Task ListAsync_WithARange_IncludesBothDaysWhole(int year, int month)
    {
        await AddMonthEdgesAsync(year, month);

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { From = new DateOnly(year, month, 1), To = new DateOnly(year, month, DateTime.DaysInMonth(year, month)) });

        Assert.Equal(["outra do último dia", "último dia", "outra do primeiro dia", "primeiro dia"], descriptions);
    }

    [Theory]
    [InlineData(2026, 9)]
    [InlineData(9999, 12)]
    public async Task ReportQueries_WithARange_IncludeBothDaysWhole(int year, int month)
    {
        await AddMonthEdgesAsync(year, month);
        var from = new DateOnly(year, month, 1);
        var to = new DateOnly(year, month, DateTime.DaysInMonth(year, month));
        await using var context = fixture.CreateContext();
        var repository = new TransactionRepository(context);

        var byMonth = await repository.SumByMonthAsync(from, to);
        var byCategory = await repository.SumExpensesByCategoryAsync(from, to);
        var byDay = await repository.SumExpensesByDayAsync(from, to);
        var withCategory = await repository.GetWithCategoryAsync(from, to);

        Assert.Equal((year, month, 0m, 15m), Assert.Single(byMonth));
        Assert.Equal(15m, Assert.Single(byCategory).Expense);
        Assert.Equal([(from, 3m), (to, 12m)], byDay.OrderBy(e => e.Date));
        Assert.Equal(
            ["outra do primeiro dia", "outra do último dia", "primeiro dia", "último dia"],
            withCategory.Select(t => t.Transaction.Description.Value).Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task ListForDuplicateCheckAsync_KeepsOnlyTheAccountsDaysAndValuesAsked()
    {
        var category = await AddCategoryAsync();
        var carteira = await AddAccountAsync("Carteira");
        var banco = await AddAccountAsync("Banco");
        await AddAsync(category, carteira,
            ("antes do primeiro dia", Day(2026, 11, 4), -42.90m),
            ("início do primeiro dia", Day(2026, 11, 5), -42.90m),
            ("meio do primeiro dia", Day(2026, 11, 5), 5m),
            ("outro valor", Day(2026, 11, 5), -10m),
            ("sinal trocado", Day(2026, 11, 5), 42.90m),
            ("fim do último dia", Day(2026, 11, 6), -42.90m),
            ("depois do último dia", Day(2026, 11, 7), -42.90m));
        await AddAsync(category, banco, ("outra conta", Day(2026, 11, 5), -42.90m));
        await using var context = fixture.CreateContext();

        var descriptions = await ListForDuplicateCheckAsync(context, [carteira.Id, Guid.NewGuid()], new DateOnly(2026, 11, 5), new DateOnly(2026, 11, 6), [-42.90m, 5m]);

        Assert.Equal(["início do primeiro dia", "meio do primeiro dia", "fim do último dia"], descriptions);
    }

    [Fact]
    public async Task ListForDuplicateCheckAsync_WithAValueNoTransactionCanHave_FindsNothing()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("cinco reais", Day(2026, 11, 5), 5m));
        await using var context = fixture.CreateContext();

        var descriptions = await ListForDuplicateCheckAsync(context, [_defaultAccount!.Id], new DateOnly(2026, 11, 5), new DateOnly(2026, 11, 5), [5.001m, 0m, 99_999_999_999_999m]);

        Assert.Empty(descriptions);
    }

    [Fact]
    public async Task ListForDuplicateCheckAsync_OrdersFromTheFirstRegisteredThenById()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var later = new Transaction(new Description("depois"), Day(2026, 11, 5), new Money(-5m), category.Id, account.Id, Utc(2026, 11, 20, 10));
        var tied = Enumerable.Range(0, 3)
            .Select(i => new Transaction(new Description($"empate {i}"), Day(2026, 11, 5), new Money(-5m), category.Id, account.Id, Utc(2026, 11, 20, 9)))
            .ToList();
        await using (var context = fixture.CreateContext())
        {
            context.Transactions.AddRange([later, .. tied]);
            await context.SaveChangesAsync();
        }
        await using var readContext = fixture.CreateContext();

        var items = await new TransactionRepository(readContext).ListForDuplicateCheckAsync([account.Id], new DateOnly(2026, 11, 5), new DateOnly(2026, 11, 5), [-5m]);

        Assert.Equal([.. tied.Select(t => t.Id).OrderBy(id => id.ToString(), StringComparer.Ordinal), later.Id], items.Select(t => t.Id));
    }

    [Fact]
    public async Task ListForDuplicateCheckAsync_UpToTheLastRepresentableDay_FindsItsTransactions()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("último dia", Day(9999, 12, 31), -1m));
        await using var context = fixture.CreateContext();

        var descriptions = await ListForDuplicateCheckAsync(context, [_defaultAccount!.Id], new DateOnly(9999, 12, 31), DateOnly.MaxValue, [-1m]);

        Assert.Equal(["último dia"], descriptions);
    }

    [Fact]
    public async Task ListForDuplicateCheckAsync_RunsInOneDatabaseCommandWithTheFiltersAndWithoutTracking()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("Feira", Day(2026, 11, 5), -42.90m));
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);

        var items = await new TransactionRepository(context).ListForDuplicateCheckAsync([_defaultAccount!.Id], new DateOnly(2026, 11, 5), new DateOnly(2026, 11, 5), [-42.90m]);

        Assert.Single(items);
        var command = Assert.Single(commands);
        Assert.Contains("WHERE", command);
        Assert.Contains("ORDER BY", command);
        Assert.Contains("ANY", command);
        Assert.Empty(context.ChangeTracker.Entries());
    }

    [Fact]
    public async Task SaveBatch_WithSequentialCreationTimes_ListsTheBatchInItsOrder()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var start = Utc(2026, 12, 2, 13, 45, 10);
        var names = Enumerable.Range(0, 50).Select(i => $"item {i:00}").ToList();
        await using (var context = fixture.CreateContext())
        {
            var repository = new TransactionRepository(context);
            for (var i = 0; i < names.Count; i++)
                await repository.AddAsync(new Transaction(new Description(names[i]), Day(2026, 11, 5), new Money(-1m), category.Id, account.Id, start.AddTicks(i * TimeSpan.TicksPerMicrosecond)));
            await context.SaveChangesAsync();
        }

        var descending = await ListDescriptionsAsync(new TransactionListQuery());
        var ascending = await ListDescriptionsAsync(new TransactionListQuery { Ascending = true });

        Assert.Equal(names.AsEnumerable().Reverse(), descending);
        Assert.Equal(names, ascending);
    }

    [Fact]
    public async Task SaveBatch_KeepsTheItemsAndChangesEachAccountBalanceByTheirSum()
    {
        var category = await AddCategoryAsync();
        var carteira = await AddAccountAsync("Carteira");
        var banco = await AddAccountAsync("Banco");
        await AddAsync(category, carteira, ("antiga", Day(2026, 10, 1), 100m));
        var batch = new[]
        {
            new Transaction(new Description("Padaria"), Day(2026, 11, 5), new Money(-12.50m), category.Id, carteira.Id),
            new Transaction(new Description("Depósito"), Day(2026, 11, 6), new Money(1500m), category.Id, banco.Id),
            new Transaction(new Description("Farmácia"), Day(2026, 11, 7), new Money(-42.90m), category.Id, carteira.Id)
        };
        var before = await BalancesAsync();
        await using (var context = fixture.CreateContext())
        {
            var repository = new TransactionRepository(context);
            foreach (var transaction in batch)
                await repository.AddAsync(transaction);
            await context.SaveChangesAsync();
        }

        var after = await BalancesAsync();
        Assert.Equal(before[carteira.Id] - 12.50m - 42.90m, after[carteira.Id]);
        Assert.Equal(before[banco.Id] + 1500m, after[banco.Id]);
        await using var readContext = fixture.CreateContext();
        var ids = batch.Select(t => t.Id).ToList();
        var stored = await readContext.Transactions.Where(t => ids.Contains(t.Id)).ToListAsync();
        Assert.Equal(
            batch.Select(t => (t.Description, t.Date, t.Value, t.CategoryId, t.AccountId)).OrderBy(t => t.Date),
            stored.Select(t => (t.Description, t.Date, t.Value, t.CategoryId, t.AccountId)).OrderBy(t => t.Date));
    }

    private async Task<Dictionary<Guid, decimal>> BalancesAsync()
    {
        await using var context = fixture.CreateContext();
        var query = new AccountListQuery { MonthStart = new DateOnly(2026, 12, 1), MonthEnd = new DateOnly(2026, 12, 31), Today = new DateOnly(2026, 12, 31) };
        var page = await new AccountRepository(context).ListWithBalancesAsync(query, AllItems);

        return page.Items.ToDictionary(a => a.Account.Id, a => a.Balance);
    }

    [Fact]
    public async Task SaveBatch_WithAnItemTheDatabaseRejects_KeepsNoneOfTheBatch()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        await using (var context = fixture.CreateContext())
        {
            var repository = new TransactionRepository(context);
            await repository.AddAsync(new Transaction(new Description("primeira"), Day(2026, 11, 5), new Money(-1m), category.Id, account.Id));
            await repository.AddAsync(new Transaction(new Description("órfã"), Day(2026, 11, 5), new Money(-1m), category.Id, Guid.NewGuid()));
            await repository.AddAsync(new Transaction(new Description("terceira"), Day(2026, 11, 5), new Money(-1m), category.Id, account.Id));

            await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync());
        }

        await using var readContext = fixture.CreateContext();
        Assert.Equal(0, await readContext.Transactions.CountAsync());
    }

    private async Task<List<Guid>> AddWithIdsAsync(Category category, Account account, int count)
    {
        var transactions = Enumerable.Range(0, count)
            .Select(i => new Transaction(new Description($"item {i}"), Day(2026, 11, 5), new Money(-(i + 1)), category.Id, account.Id))
            .ToList();
        await using var context = fixture.CreateContext();
        context.Transactions.AddRange(transactions);
        await context.SaveChangesAsync();

        return transactions.Select(t => t.Id).ToList();
    }

    private async Task<int> DeleteByIdsAsync(IReadOnlyCollection<Guid> ids)
    {
        await using var context = fixture.CreateContext();

        return await new TransactionRepository(context).DeleteByIdsAsync(ids);
    }

    private async Task<List<Guid>> RemainingIdsAsync()
    {
        await using var context = fixture.CreateContext();

        return await context.Transactions.Select(t => t.Id).ToListAsync();
    }

    [Fact]
    public async Task DeleteByIdsAsync_DeletesOnlyTheIdsAskedAndKeepsTheOthers()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var ids = await AddWithIdsAsync(category, account, 5);

        var deleted = await DeleteByIdsAsync([ids[0], ids[2], ids[4]]);

        Assert.Equal(3, deleted);
        Assert.Equal(new[] { ids[1], ids[3] }.Order(), (await RemainingIdsAsync()).Order());
    }

    [Fact]
    public async Task DeleteByIdsAsync_WithUnknownIdsAndIdsOfOtherEntities_CountsOnlyTheRowsDeleted()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var ids = await AddWithIdsAsync(category, account, 3);

        var deleted = await DeleteByIdsAsync([ids[1], Guid.NewGuid(), category.Id, account.Id]);

        Assert.Equal(1, deleted);
        Assert.Equal(new[] { ids[0], ids[2] }.Order(), (await RemainingIdsAsync()).Order());
        await using var context = fixture.CreateContext();
        Assert.Equal(1, await context.Categories.CountAsync());
        Assert.Equal(1, await context.Accounts.CountAsync());
    }

    [Fact]
    public async Task DeleteByIdsAsync_WithNoExistingId_ReturnsZeroAndDeletesNothing()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var ids = await AddWithIdsAsync(category, account, 2);

        var deleted = await DeleteByIdsAsync([Guid.NewGuid(), Guid.NewGuid()]);

        Assert.Equal(0, deleted);
        Assert.Equal(ids.Order(), (await RemainingIdsAsync()).Order());
    }

    [Fact]
    public async Task DeleteByIdsAsync_RunsOneDeleteCommandWithTheIdsAsParameterAndNoSelectBefore()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var ids = await AddWithIdsAsync(category, account, 3);
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);

        var deleted = await new TransactionRepository(context).DeleteByIdsAsync([ids[0], ids[1]]);

        Assert.Equal(2, deleted);
        var command = Assert.Single(commands);
        Assert.Contains("DELETE FROM", command);
        Assert.DoesNotContain("SELECT", command);
        Assert.Contains("ANY", command);
        Assert.Empty(context.ChangeTracker.Entries());
        foreach (var id in ids)
            Assert.DoesNotContain(id.ToString(), command, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task DeleteByIdsAsync_TwoConcurrentRequestsWithCommonIdsInOppositeOrders_CountEachTransactionOnce()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();

        for (var round = 0; round < 5; round++)
        {
            var ids = await AddWithIdsAsync(category, account, 200);
            var ascending = ids.Order().ToList();
            var descending = ascending.AsEnumerable().Reverse().ToList();
            await Task.Yield();

            var results = await Task.WhenAll(
                Task.Run(() => DeleteByIdsAsync(ascending)),
                Task.Run(() => DeleteByIdsAsync(descending)));

            Assert.Equal(ids.Count, results.Sum());
            Assert.Empty(await RemainingIdsAsync());
        }
    }

    [Fact]
    public async Task DeleteByIdsAsync_DeletedTransactionsNoLongerAppearInTheListOrInTheDuplicateCheck()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var ids = await AddWithIdsAsync(category, account, 3);
        var kept = ids[2];

        await DeleteByIdsAsync([ids[0], ids[1]]);

        await using var context = fixture.CreateContext();
        var repository = new TransactionRepository(context);
        var listed = await repository.ListAsync(new TransactionListQuery(), AllItems);
        Assert.Equal([kept], listed.Items.Select(t => t.Id));
        var duplicates = await repository.ListForDuplicateCheckAsync([account.Id], new DateOnly(2026, 11, 5), new DateOnly(2026, 11, 5), [-1m, -2m, -3m]);
        Assert.Equal([kept], duplicates.Select(t => t.Id));
    }

    [Fact]
    public async Task GetByIdAsync_RowThatBreaksARuleOfTheEntity_ReturnsItAsSaved()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var id = (await AddWithIdsAsync(category, account, 1))[0];
        var date = Day(2026, 11, 5);
        var createdAt = Utc(2026, 1, 2);
        var updatedAt = Utc(2026, 2, 3);
        await using (var setup = fixture.CreateContext())
            await setup.Database.ExecuteSqlAsync($"""
                UPDATE "Transactions"
                SET "Description" = '  Mercado  ', "Date" = {date}, "Value" = 0, "CreatedAt" = {createdAt}, "UpdatedAt" = {updatedAt}
                WHERE "Id" = {id}
                """);

        await using var context = fixture.CreateContext();
        var saved = await new TransactionRepository(context).GetByIdAsync(id);

        Assert.NotNull(saved);
        Assert.Equal(id, saved.Id);
        Assert.Equal("  Mercado  ", saved.Description.Value);
        Assert.Equal(date, saved.Date);
        Assert.Equal(0m, saved.Value.Amount);
        Assert.Equal(category.Id, saved.CategoryId);
        Assert.Equal(account.Id, saved.AccountId);
        Assert.Equal(createdAt, saved.CreatedAt);
        Assert.Equal(updatedAt, saved.UpdatedAt);
    }
}
