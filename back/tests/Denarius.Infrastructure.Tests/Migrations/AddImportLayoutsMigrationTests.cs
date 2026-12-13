using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Denarius.Infrastructure.Tests.Migrations;

/// <summary>
/// Each test starts from the migration before the layouts, with the other tables holding a row each, and leaves the
/// database there, so the order of the tests does not matter.
/// </summary>
public class AddImportLayoutsMigrationTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    private const string PreviousMigration = "20261111012605_AddAccounts";
    private static readonly string[] LayoutTables = ["DelimitedTextImportLayouts", "ImportLayoutFields", "ImportLayouts"];

    public async Task InitializeAsync()
    {
        await MigrateAsync(PreviousMigration);
        await ExecuteAsync("""TRUNCATE TABLE "Transactions", "Categories", "Accounts" CASCADE""");
        await ExecuteAsync("""
            INSERT INTO "Categories" ("Id", "Name", "Color", "CreatedAt", "UpdatedAt")
            VALUES ('11111111-1111-1111-1111-111111111111', 'Mercado', '#FF0000', now(), now());
            INSERT INTO "Accounts" ("Id", "Name", "Color", "CreatedAt", "UpdatedAt")
            VALUES ('44444444-4444-4444-4444-444444444444', 'Carteira', '#0000FF', now(), now());
            INSERT INTO "Transactions" ("Id", "Description", "Date", "Value", "CategoryId", "AccountId", "CreatedAt", "UpdatedAt")
            VALUES ('22222222-2222-2222-2222-222222222222', 'Salário', '2026-09-05', 1000.50, '11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444444', now(), now());
            """);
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

    private Task<List<string>> TablesAsync() => QueryAsync<string>("""
        SELECT table_name AS "Value" FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name IN ('ImportLayouts', 'DelimitedTextImportLayouts', 'ImportLayoutFields')
        ORDER BY table_name
        """);

    public record ColumnRow(string TableName, string ColumnName, string IsNullable, string DataType);

    private Task<List<ColumnRow>> ColumnsAsync() => QueryAsync<ColumnRow>("""
        SELECT table_name AS "TableName", column_name AS "ColumnName", is_nullable AS "IsNullable", data_type AS "DataType"
        FROM information_schema.columns
        WHERE table_name IN ('ImportLayouts', 'DelimitedTextImportLayouts', 'ImportLayoutFields')
        """);

    public record ForeignKeyRow(string TableName, string ColumnName, string ReferencedTable, string DeleteRule);

    private Task<List<ForeignKeyRow>> ForeignKeysAsync() => QueryAsync<ForeignKeyRow>("""
        SELECT tc.table_name AS "TableName", kcu.column_name AS "ColumnName", ccu.table_name AS "ReferencedTable", rc.delete_rule AS "DeleteRule"
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
        JOIN information_schema.referential_constraints rc ON rc.constraint_name = tc.constraint_name AND rc.constraint_schema = tc.table_schema
        JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.constraint_schema = tc.table_schema
        WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_name IN ('ImportLayouts', 'DelimitedTextImportLayouts', 'ImportLayoutFields')
        """);

    /// <summary>The rows of the transactions, the categories and the accounts.</summary>
    private Task<List<long>> OtherTableCountsAsync() => QueryAsync<long>("""
        SELECT (SELECT count(*) FROM "Transactions") AS "Value"
        UNION ALL SELECT (SELECT count(*) FROM "Categories")
        UNION ALL SELECT (SELECT count(*) FROM "Accounts")
        """);

    [Fact]
    public async Task Up_CreatesTheThreeTables()
    {
        await MigrateAsync(null);

        Assert.Equal(LayoutTables.Order(), await TablesAsync());
    }

    [Fact]
    public async Task Up_MakesTheFormatOptionsRequired_AndSavesTheEnumsAsText()
    {
        await MigrateAsync(null);

        var columns = await ColumnsAsync();
        var required = columns.Where(c => c.IsNullable == "NO").Select(c => $"{c.TableName}.{c.ColumnName}").ToHashSet();
        var nullable = columns.Where(c => c.IsNullable == "YES").Select(c => $"{c.TableName}.{c.ColumnName}").ToHashSet();

        Assert.Contains("DelimitedTextImportLayouts.Separator", required);
        Assert.Contains("DelimitedTextImportLayouts.ColumnCount", required);
        Assert.Contains("ImportLayouts.Name", required);
        Assert.Contains("ImportLayouts.SkippedLines", required);
        Assert.Contains("ImportLayouts.HasHeader", required);
        Assert.Contains("ImportLayouts.InvertSign", required);
        Assert.Contains("ImportLayoutFields.Position", required);
        Assert.Contains("ImportLayoutFields.Destination", required);
        Assert.Contains("ImportLayouts.DefaultCategoryId", nullable);
        Assert.Contains("ImportLayouts.DefaultAccountId", nullable);
        Assert.Contains("ImportLayoutFields.DateFormat", nullable);
        Assert.Contains("ImportLayoutFields.ValueFormat", nullable);
        Assert.Equal(
            ["character varying", "character varying", "character varying"],
            columns.Where(c => c.TableName == "ImportLayoutFields" && c.ColumnName is "Destination" or "DateFormat" or "ValueFormat").Select(c => c.DataType));
    }

    [Fact]
    public async Task Up_CreatesTheForeignKeys_ClearingTheDefaultsAndCascadingTheRest()
    {
        await MigrateAsync(null);

        var keys = (await ForeignKeysAsync()).Select(k => (k.TableName, k.ColumnName, k.ReferencedTable, k.DeleteRule)).Order().ToList();

        Assert.Equal(
            new (string, string, string, string)[]
            {
                ("DelimitedTextImportLayouts", "Id", "ImportLayouts", "CASCADE"),
                ("ImportLayoutFields", "ImportLayoutId", "ImportLayouts", "CASCADE"),
                ("ImportLayouts", "DefaultAccountId", "Accounts", "SET NULL"),
                ("ImportLayouts", "DefaultCategoryId", "Categories", "SET NULL")
            }.Order(),
            keys);
    }

    [Fact]
    public async Task Up_DoesNotTouchTheExistingTables()
    {
        await MigrateAsync(null);

        var counts = await OtherTableCountsAsync();
        Assert.Equal(new long[] { 1, 1, 1 }, counts);
    }

    [Fact]
    public async Task Down_RemovesTheThreeTablesAndKeepsTheOthers_AndUpWorksAgain()
    {
        await MigrateAsync(null);
        await ExecuteAsync("""
            INSERT INTO "ImportLayouts" ("Id", "Name", "DefaultCategoryId", "DefaultAccountId", "SkippedLines", "HasHeader", "InvertSign", "CreatedAt", "UpdatedAt")
            VALUES ('55555555-5555-5555-5555-555555555555', 'Banco', '11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444444', 0, true, false, now(), now());
            INSERT INTO "DelimitedTextImportLayouts" ("Id", "Separator", "ColumnCount")
            VALUES ('55555555-5555-5555-5555-555555555555', ';', 3);
            """);

        await MigrateAsync(PreviousMigration);

        Assert.Empty(await TablesAsync());
        var counts = await OtherTableCountsAsync();
        Assert.Equal(new long[] { 1, 1, 1 }, counts);

        await MigrateAsync(null);

        Assert.Equal(LayoutTables.Order(), await TablesAsync());
    }
}
