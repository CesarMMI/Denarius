using Denarius.Application.Accounts.List;
using Denarius.Application.Shared;
using Denarius.Application.Transactions.List;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Persistence;
using Denarius.Infrastructure.Queries;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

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

    [Fact]
    public async Task ListForDuplicateCheckAsync_WithTheExtremesOfTheCalendar_FindsTheirTransactions()
    {
        await AddCalendarExtremesAsync();
        var (from, to) = (Day(1, 1, 2), Day(9999, 12, 31));
        await using var context = fixture.CreateContext();

        var duplicates = await new TransactionRepository(context).ListForDuplicateCheckAsync([_defaultAccount!.Id], from, to, [-10m, -20m]);

        Assert.Equal([from, to], duplicates.Select(t => t.Date).Order());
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

    private static async Task<List<string>> ListForDuplicateCheckAsync(DenariusDbContext context, IReadOnlyCollection<Guid> accountIds, DateOnly from, DateOnly to, IReadOnlyCollection<decimal> values) =>
        (await new TransactionRepository(context).ListForDuplicateCheckAsync(accountIds, from, to, values)).Select(t => t.Description.Value).ToList();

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
        var page = await new AccountQueries(context).ListWithBalancesAsync(query, AllItems);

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
        var listed = await new TransactionQueries(context).ListAsync(new TransactionListQuery(), AllItems);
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
