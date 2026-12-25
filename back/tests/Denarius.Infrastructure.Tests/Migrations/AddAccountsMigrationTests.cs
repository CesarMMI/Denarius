using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;

namespace Denarius.Infrastructure.Tests.Migrations;

/// <summary>
/// Each test starts from the migration before the accounts, with no rows, and leaves the database there, so the
/// order of the tests does not matter.
/// </summary>
public class AddAccountsMigrationTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    private const string PreviousMigration = "20261011184255_AddPortugueseCollation";

    public async Task InitializeAsync()
    {
        await MigrateAsync(PreviousMigration);
        await ExecuteAsync("""TRUNCATE TABLE "Transactions", "Categories" CASCADE""");
    }

    public Task DisposeAsync() => MigrateAsync(PreviousMigration);

    private async Task MigrateAsync(string? targetMigration)
    {
        await using var context = fixture.CreateContext();
        await context.GetService<IMigrator>().MigrateAsync(targetMigration);
    }

    private async Task ExecuteAsync(string sql)
    {
        await using var context = fixture.CreateContext();
        await context.Database.ExecuteSqlRawAsync(sql);
    }

    private async Task<List<T>> QueryAsync<T>(string sql)
    {
        await using var context = fixture.CreateContext();
        return await context.Database.SqlQueryRaw<T>(sql).ToListAsync();
    }

    /// <summary>Two transactions as they were stored before the accounts existed.</summary>
    private Task AddLegacyTransactionsAsync() => ExecuteAsync("""
        INSERT INTO "Categories" ("Id", "Name", "Color", "CreatedAt", "UpdatedAt")
        VALUES ('11111111-1111-1111-1111-111111111111', 'Mercado', '#FF0000', now(), now());
        INSERT INTO "Transactions" ("Id", "Description", "Date", "Value", "CategoryId", "CreatedAt", "UpdatedAt")
        VALUES ('22222222-2222-2222-2222-222222222222', 'Salário', '2026-09-05', 1000.50, '11111111-1111-1111-1111-111111111111', now(), now()),
               ('33333333-3333-3333-3333-333333333333', NULL, '2026-09-06', -200.25, '11111111-1111-1111-1111-111111111111', now(), now());
        """);

    public record AccountRow(Guid Id, string Name, string Color, DateTime CreatedAt, DateTime UpdatedAt);

    private Task<List<AccountRow>> AccountsAsync() =>
        QueryAsync<AccountRow>("""SELECT "Id", "Name", "Color", "CreatedAt", "UpdatedAt" FROM "Accounts" """);

    [Fact]
    public async Task Up_WithTransactions_PutsThemAllInTheMainAccount()
    {
        await AddLegacyTransactionsAsync();

        await MigrateAsync(null);

        var account = Assert.Single(await AccountsAsync());
        Assert.NotEqual(Guid.Empty, account.Id);
        Assert.Equal("Conta principal", account.Name);
        Assert.Equal("#607D8B", account.Color);
        Assert.NotEqual(default, account.CreatedAt);
        Assert.Equal(account.CreatedAt, account.UpdatedAt);
        Assert.Equal(
            [account.Id, account.Id],
            await QueryAsync<Guid>("""SELECT "AccountId" AS "Value" FROM "Transactions" """));
        Assert.Equal([800.25m], await QueryAsync<decimal>("""SELECT sum("Value") AS "Value" FROM "Transactions" """));
    }

    [Fact]
    public async Task Up_WithoutTransactions_CreatesNoAccount()
    {
        await MigrateAsync(null);

        Assert.Empty(await AccountsAsync());
    }

    [Fact]
    public async Task Up_MakesTheAccountRequiredForNewTransactions()
    {
        await MigrateAsync(null);

        var exception = await Assert.ThrowsAsync<PostgresException>(() => ExecuteAsync("""
            INSERT INTO "Categories" ("Id", "Name", "Color", "CreatedAt", "UpdatedAt")
            VALUES ('11111111-1111-1111-1111-111111111111', 'Mercado', '#FF0000', now(), now());
            INSERT INTO "Transactions" ("Id", "Description", "Date", "Value", "CategoryId", "CreatedAt", "UpdatedAt")
            VALUES ('22222222-2222-2222-2222-222222222222', 'Salário', '2026-09-05', 10, '11111111-1111-1111-1111-111111111111', now(), now());
            """));

        Assert.Equal((PostgresErrorCodes.NotNullViolation, "AccountId"), (exception.SqlState, exception.ColumnName));
    }

    [Fact]
    public async Task Down_KeepsEveryTransactionAndDropsTheAccounts_AndUpWorksAgain()
    {
        await AddLegacyTransactionsAsync();
        await MigrateAsync(null);

        await MigrateAsync(PreviousMigration);

        Assert.Equal(
            [(Guid.Parse("22222222-2222-2222-2222-222222222222"), 1000.50m), (Guid.Parse("33333333-3333-3333-3333-333333333333"), -200.25m)],
            (await QueryAsync<TransactionRow>("""SELECT "Id", "Value" FROM "Transactions" ORDER BY "Id" """)).Select(t => (t.Id, t.Value)));
        Assert.Empty(await QueryAsync<string>("""SELECT table_name AS "Value" FROM information_schema.tables WHERE table_name = 'Accounts'"""));
        Assert.Empty(await QueryAsync<string>("""SELECT column_name AS "Value" FROM information_schema.columns WHERE table_name = 'Transactions' AND column_name = 'AccountId'"""));

        await MigrateAsync(null);

        Assert.Equal("Conta principal", Assert.Single(await AccountsAsync()).Name);
    }

    public record TransactionRow(Guid Id, decimal Value);
}
