using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Repositories;

public class AccountRepositoryTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    public async Task InitializeAsync()
    {
        await using var context = fixture.CreateContext();
        await context.Database.ExecuteSqlRawAsync("""TRUNCATE TABLE "Transactions", "Categories", "Accounts" CASCADE""");
    }

    public Task DisposeAsync() => Task.CompletedTask;

    private static DateTime Utc(int year, int month, int day, int hour = 0, int minute = 0, int second = 0, int millisecond = 0) =>
        new(year, month, day, hour, minute, second, millisecond, DateTimeKind.Utc);

    private int _created;

    /// <summary>Adds an account created after the ones before it.</summary>
    private async Task<Account> AddAccountAsync(string name)
    {
        await using var context = fixture.CreateContext();
        var account = new Account(new Name(name), new Color("#0000FF")) { CreatedAt = Utc(2026, 1, 1).AddMinutes(_created++) };
        context.Accounts.Add(account);
        await context.SaveChangesAsync();

        return account;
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
