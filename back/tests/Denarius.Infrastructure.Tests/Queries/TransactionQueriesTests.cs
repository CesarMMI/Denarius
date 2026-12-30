using Denarius.Application;
using Denarius.Application.Shared;
using Denarius.Application.Transactions;
using Denarius.Application.Transactions.Create;
using Denarius.Application.Transactions.List;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Persistence;
using Denarius.Infrastructure.Queries;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Denarius.Infrastructure.Tests.Queries;

public class TransactionQueriesTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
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
        var transactions = (await new TransactionQueries(context).ListAsync(query, AllItems)).Items;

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

    [Theory]
    [InlineData(1, 1, "primeiro dia")]
    [InlineData(9999, 12, "último dia")]
    public async Task ListAsync_WithTheMonthOfAnExtremeOfTheCalendar_FindsItsTransaction(int year, int month, string expected)
    {
        await AddCalendarExtremesAsync();

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { From = Day(year, month, 1), To = Day(year, month, 31) });

        Assert.Equal([expected], descriptions);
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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.Date, Ascending = ascending });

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
    [InlineData(TransactionType.All, new[] { "Salário", "Cinema" })]
    [InlineData(TransactionType.In, new[] { "Salário" })]
    [InlineData(TransactionType.Out, new[] { "Cinema" })]
    public async Task ListAsync_WithType_KeepsOnlyTransactionsOfThatType(TransactionType type, string[] expected)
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
        var queries = new TransactionQueries(context);

        var transactions = (await queries.ListAsync(new TransactionListQuery { CategoryId = leisure.Id }, AllItems)).Items.ToList();

        Assert.Equal(["Show", "Cinema"], transactions.Select(t => t.Description.Value));
        Assert.All(transactions, t => Assert.Equal(leisure.Id, t.CategoryId));
        Assert.Empty((await queries.ListAsync(new TransactionListQuery { CategoryId = Guid.NewGuid() }, AllItems)).Items);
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
        var queries = new TransactionQueries(context);

        var transactions = (await queries.ListAsync(new TransactionListQuery { AccountId = wallet.Id }, AllItems)).Items.ToList();

        Assert.Equal(["Show", "Cinema"], transactions.Select(t => t.Description.Value));
        Assert.All(transactions, t => Assert.Equal(wallet.Id, t.AccountId));
        Assert.Empty((await queries.ListAsync(new TransactionListQuery { AccountId = Guid.NewGuid() }, AllItems)).Items);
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
            Type = TransactionType.Out,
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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.Date, Ascending = true });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.Value, Ascending = ascending });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.Value, Ascending = ascending });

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

        var transactions = (await new TransactionQueries(context).ListAsync(new TransactionListQuery
        {
            Description = "cinema",
            From = new DateOnly(2026, 8, 1),
            To = new DateOnly(2026, 8, 31),
            Type = TransactionType.Out,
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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.Description, Ascending = ascending });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.CategoryName, Ascending = ascending });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.Date, Ascending = ascending });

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

        var transactions = (await new TransactionQueries(context).ListAsync(new TransactionListQuery { SortBy = TransactionOrderField.Description, Ascending = true }, AllItems)).Items;

        Assert.Equal([-30m, -20m, -10m], transactions.Select(t => t.Value.Amount));
    }

    [Fact]
    public async Task ListAsync_RunsTheFiltersAndTheOrderingInTheDatabase()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("Farmácia", Day(2026, 3, 1), -10m), ("Mercado", Day(2026, 4, 1), -10m));
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);

        var transactions = (await new TransactionQueries(context).ListAsync(new TransactionListQuery
        {
            Description = "farmacia",
            From = new DateOnly(2026, 3, 1),
            To = new DateOnly(2026, 3, 31),
            Type = TransactionType.Out,
            CategoryId = category.Id,
            SortBy = TransactionOrderField.Value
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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.Description, Ascending = ascending });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.Description, Ascending = true });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.Description, Ascending = ascending });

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

        var transactions = (await new TransactionQueries(context).ListAsync(new TransactionListQuery { SortBy = TransactionOrderField.Description, Ascending = ascending }, AllItems)).Items;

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.CategoryName, Ascending = ascending });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.CategoryName, Ascending = true });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.AccountName, Ascending = ascending });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.AccountName, Ascending = ascending });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.AccountName, Ascending = ascending });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.AccountName, Ascending = ascending });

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

        var descriptions = await ListDescriptionsAsync(new TransactionListQuery { SortBy = TransactionOrderField.AccountName, Ascending = ascending, AccountId = wallet.Id });

        Assert.Equal(["A", "C", "B"], descriptions);
    }

    [Fact]
    public async Task ListAsync_JoinsTheAccountsOnlyWhenOrderingByAccountName()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("Mercado", Day(2026, 3, 1), -10m));

        async Task<string> CommandAsync(TransactionOrderField sortBy)
        {
            var commands = new List<string>();
            await using var context = fixture.CreateContext(commands.Add);
            await new TransactionQueries(context).ListAsync(new TransactionListQuery { SortBy = sortBy }, AllItems);

            // The count, then the page.
            Assert.Equal(2, commands.Count);
            return commands[1];
        }

        var byAccountName = await CommandAsync(TransactionOrderField.AccountName);
        var byCategoryName = await CommandAsync(TransactionOrderField.CategoryName);
        var byDescription = await CommandAsync(TransactionOrderField.Description);
        var byDate = await CommandAsync(TransactionOrderField.Date);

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
            Type = TransactionType.Out,
            CategoryId = market.Id,
            AccountId = wallet.Id,
            SortBy = TransactionOrderField.AccountName,
            Ascending = ascending
        };

        var page = await new TransactionQueries(context).ListAsync(query, new Page(2, 2));

        Assert.Equal(["Feira 1"], page.Items.Select(t => t.Description.Value));
        Assert.Equal(3, page.Total);
    }

    [Fact]
    public async Task ListAsync_JoinsTheCategoriesOnlyWhenOrderingByCategoryName()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category, ("Mercado", Day(2026, 3, 1), -10m));

        async Task<string> CommandAsync(TransactionOrderField sortBy)
        {
            var commands = new List<string>();
            await using var context = fixture.CreateContext(commands.Add);
            await new TransactionQueries(context).ListAsync(new TransactionListQuery { SortBy = sortBy }, AllItems);

            // The count, then the page.
            Assert.Equal(2, commands.Count);
            return commands[1];
        }

        var byCategoryName = await CommandAsync(TransactionOrderField.CategoryName);
        var byDescription = await CommandAsync(TransactionOrderField.Description);
        var byDate = await CommandAsync(TransactionOrderField.Date);

        Assert.Contains("JOIN \"Categories\"", byCategoryName);
        Assert.Contains("COLLATE pt_br_icu", byCategoryName);
        Assert.DoesNotContain("Categories", byDescription);
        Assert.Contains("COLLATE pt_br_icu", byDescription);
        Assert.DoesNotContain("Categories", byDate);
        Assert.DoesNotContain("COLLATE", byDate);
    }

    public static TheoryData<TransactionOrderField, bool> EveryOrdering()
    {
        var data = new TheoryData<TransactionOrderField, bool>();
        foreach (var field in Enum.GetValues<TransactionOrderField>())
        {
            data.Add(field, true);
            data.Add(field, false);
        }

        return data;
    }

    [Theory]
    [MemberData(nameof(EveryOrdering))]
    public async Task ListAsync_FullTie_OrdersByTheIdAscending(TransactionOrderField sortBy, bool ascending)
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
        var page = await new TransactionQueries(context).ListAsync(new TransactionListQuery { SortBy = sortBy, Ascending = ascending }, AllItems);
        var byId = await context.Transactions.OrderBy(t => t.Id).Select(t => t.Id).ToListAsync();

        Assert.Equal(byId, page.Items.Select(t => t.Id));
    }

    [Theory]
    [MemberData(nameof(EveryOrdering))]
    public async Task ListAsync_EveryPage_TogetherAreTheWholeListInTheSameOrder(TransactionOrderField sortBy, bool ascending)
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
        var queries = new TransactionQueries(context);

        var whole = (await queries.ListAsync(query, AllItems)).Items.Select(t => t.Id).ToList();
        var paged = new List<Guid>();
        var totals = new HashSet<int>();
        for (var number = 1; number <= 4; number++)
        {
            var page = await queries.ListAsync(query, new Page(number, 3));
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

        var page = await new TransactionQueries(context).ListAsync(new TransactionListQuery
        {
            Description = "feira",
            From = new DateOnly(2026, 3, 1),
            To = new DateOnly(2026, 3, 31),
            Type = TransactionType.Out,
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

        var page = await new TransactionQueries(context).ListAsync(new TransactionListQuery(), new Page(int.MaxValue, Page.MaxSize));

        Assert.Empty(page.Items);
        Assert.Equal(2, page.Total);
    }

    [Fact]
    public async Task UseCase_WithDateRef_ListsItsWholeMonth()
    {
        var category = await AddCategoryAsync();
        await AddAsync(category,
            ("fim de fevereiro", Day(2026, 2, 28), -10m),
            ("início de março", Day(2026, 3, 1), -10m),
            ("fim de março", Day(2026, 3, 31), -10m),
            ("início de abril", Day(2026, 4, 1), -10m));
        await using var context = fixture.CreateContext();
        var services = new ServiceCollection().AddApplication();
        services.AddScoped<ITransactionQueries>(_ => new TransactionQueries(context));
        await using var provider = services.BuildServiceProvider();
        await using var scope = provider.CreateAsyncScope();
        var useCase = scope.ServiceProvider.GetRequiredService<IListTransactionsUseCase>();

        var output = await useCase.Execute(new ListTransactionsInput { DateRef = new DateOnly(2026, 3, 15) });

        Assert.Equal(["fim de março", "início de março"], output.Items.Select(t => t.Description));
    }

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
}
