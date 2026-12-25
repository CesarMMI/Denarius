using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;

namespace Denarius.Infrastructure.Tests.Migrations;

/// <summary>
/// Each case runs with the session of the database in UTC and in America/Sao_Paulo, since a conversion of the date
/// that depended on it would change the day. Each test starts from the migration before the change, with no rows, and
/// leaves the database there, so the order of the tests does not matter.
/// </summary>
public class RequireTransactionDescriptionAndStoreDateAsDayMigrationTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    private const string PreviousMigration = "20261213115913_AddImportLayouts";

    public async Task InitializeAsync()
    {
        await MigrateAsync("UTC", PreviousMigration);
        await ExecuteAsync("UTC", """TRUNCATE TABLE "Transactions", "Categories", "Accounts" CASCADE""");
    }

    public Task DisposeAsync() => MigrateAsync("UTC", PreviousMigration);

    private string ConnectionString(string timeZone) =>
        new NpgsqlConnectionStringBuilder(fixture.ConnectionString) { Timezone = timeZone }.ConnectionString;

    private async Task MigrateAsync(string timeZone, string? targetMigration)
    {
        await using var context = PostgreSqlFixture.CreateContextFor(ConnectionString(timeZone));
        Assert.Equal([timeZone], await context.Database.SqlQueryRaw<string>("""SELECT current_setting('TimeZone') AS "Value" """).ToListAsync());

        await context.GetService<IMigrator>().MigrateAsync(targetMigration);
    }

    private async Task ExecuteAsync(string timeZone, string sql)
    {
        await using var context = PostgreSqlFixture.CreateContextFor(ConnectionString(timeZone));
        await context.Database.ExecuteSqlRawAsync(sql);
    }

    private async Task<List<T>> QueryAsync<T>(string timeZone, string sql)
    {
        await using var context = PostgreSqlFixture.CreateContextFor(ConnectionString(timeZone));
        return await context.Database.SqlQueryRaw<T>(sql).ToListAsync();
    }

    /// <summary>The dates as they were stored before the change, each with the day the API answered for it.</summary>
    private static readonly (string Stored, string Day)[] Legacy =
    [
        ("2026-11-30 00:00:00+00", "2026-11-30"),
        ("2026-11-30 23:59:59.999999+00", "2026-11-30"),
        ("0001-01-02 00:00:00+00", "0001-01-02"),
        ("9999-12-31 00:00:00+00", "9999-12-31"),
        // How Npgsql saved the last day of the calendar.
        ("infinity", "9999-12-31")
    ];

    private Task AddLegacyTransactionsAsync(string timeZone) => ExecuteAsync(timeZone, $"""
        INSERT INTO "Categories" ("Id", "Name", "Color", "CreatedAt", "UpdatedAt")
        VALUES ('11111111-1111-1111-1111-111111111111', 'Mercado', '#FF0000', now(), now());
        INSERT INTO "Accounts" ("Id", "Name", "Color", "CreatedAt", "UpdatedAt")
        VALUES ('22222222-2222-2222-2222-222222222222', 'Carteira', '#0000FF', now(), now());
        INSERT INTO "Transactions" ("Id", "Description", "Date", "Value", "CategoryId", "AccountId", "CreatedAt", "UpdatedAt")
        VALUES {string.Join(", ", Legacy.Select((row, i) => $"('{Id(i)}', 'Feira {i}', '{row.Stored}', {i + 1}.25, '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '2026-01-02 03:04:05.123456+00', '2026-02-03 04:05:06.654321+00')"))};
        """);

    private static string Id(int i) => $"00000000-0000-0000-0000-00000000000{i}";

    /// <summary>Everything but the date, with the instants written in UTC whatever the session.</summary>
    private Task<List<string>> OtherColumnsAsync(string timeZone) => QueryAsync<string>(timeZone, """
        SELECT concat_ws('|', "Id", "Description", "Value", "CategoryId", "AccountId", "CreatedAt" AT TIME ZONE 'UTC', "UpdatedAt" AT TIME ZONE 'UTC') AS "Value"
        FROM "Transactions" ORDER BY "Id"
        """);

    private Task<List<string>> DaysAsync(string timeZone) =>
        QueryAsync<string>(timeZone, """SELECT "Date"::text AS "Value" FROM "Transactions" ORDER BY "Id" """);

    private Task<List<string>> InstantsInUtcAsync(string timeZone) =>
        QueryAsync<string>(timeZone, """SELECT ("Date" AT TIME ZONE 'UTC')::text AS "Value" FROM "Transactions" ORDER BY "Id" """);

    private async Task<string> DateTypeAsync(string timeZone) => Assert.Single(await QueryAsync<string>(timeZone, """
        SELECT data_type AS "Value" FROM information_schema.columns WHERE table_name = 'Transactions' AND column_name = 'Date'
        """));

    private Task<List<string>> DateIndexAsync(string timeZone) =>
        QueryAsync<string>(timeZone, """SELECT indexdef AS "Value" FROM pg_indexes WHERE indexname = 'IX_Transactions_Date' """);

    [Theory]
    [InlineData("UTC")]
    [InlineData("America/Sao_Paulo")]
    public async Task Up_KeepsTheDayTheApiAnsweredAndEverythingElse(string timeZone)
    {
        await AddLegacyTransactionsAsync(timeZone);
        var before = await OtherColumnsAsync(timeZone);
        var index = await DateIndexAsync(timeZone);

        await MigrateAsync(timeZone, null);

        Assert.Equal("date", await DateTypeAsync(timeZone));
        Assert.Equal(Legacy.Select(row => row.Day), await DaysAsync(timeZone));
        Assert.Equal(before, await OtherColumnsAsync(timeZone));
        Assert.Single(index);
        Assert.Equal(index, await DateIndexAsync(timeZone));
    }

    [Theory]
    [InlineData("UTC")]
    [InlineData("America/Sao_Paulo")]
    public async Task Down_GivesTheMidnightInUtcOfEachDay_AndUpWorksAgain(string timeZone)
    {
        await AddLegacyTransactionsAsync(timeZone);
        var before = await OtherColumnsAsync(timeZone);
        await MigrateAsync(timeZone, null);

        await MigrateAsync(timeZone, PreviousMigration);

        Assert.Equal("timestamp with time zone", await DateTypeAsync(timeZone));
        Assert.Equal(Legacy.Select(row => $"{row.Day} 00:00:00"), await InstantsInUtcAsync(timeZone));
        Assert.Equal(before, await OtherColumnsAsync(timeZone));
        Assert.Single(await DateIndexAsync(timeZone));

        await MigrateAsync(timeZone, null);

        Assert.Equal("date", await DateTypeAsync(timeZone));
        Assert.Equal(Legacy.Select(row => row.Day), await DaysAsync(timeZone));
        Assert.Equal(before, await OtherColumnsAsync(timeZone));
    }

    private const string Market = "11111111-1111-1111-1111-111111111111";
    private const string Leisure = "33333333-3333-3333-3333-333333333333";

    /// <summary>Every character .NET counts as white space, the ones the rule of the description removes.</summary>
    private static readonly string[] WhiteSpaces = Enumerable.Range(char.MinValue, char.MaxValue + 1)
        .Select(i => (char)i).Where(char.IsWhiteSpace).Select(c => c.ToString()).ToArray();

    /// <summary>No description, in every way it could have been saved.</summary>
    private static readonly string?[] Blank = [null, "", "   ", string.Concat(WhiteSpaces), .. WhiteSpaces];

    /// <summary>Descriptions, which stay as they are: the last one is a zero width space, which is not white space.</summary>
    private static readonly string[] Filled = ["Feira", "  Mercado  ", "a\tb", "x", "\u200B"];

    /// <summary>Adds each description to the two categories, and returns what each transaction must have after the migration.</summary>
    private async Task<Dictionary<Guid, string>> AddDescribedAndUndescribedAsync(string timeZone)
    {
        await ExecuteAsync(timeZone, $"""
            INSERT INTO "Categories" ("Id", "Name", "Color", "CreatedAt", "UpdatedAt")
            VALUES ('{Market}', 'Mercado', '#FF0000', now(), now()), ('{Leisure}', 'Lazer', '#00FF00', now(), now());
            INSERT INTO "Accounts" ("Id", "Name", "Color", "CreatedAt", "UpdatedAt")
            VALUES ('22222222-2222-2222-2222-222222222222', 'Carteira', '#0000FF', now(), now());
            """);

        var expected = new Dictionary<Guid, string>();
        await using var context = PostgreSqlFixture.CreateContextFor(ConnectionString(timeZone));
        foreach (var (category, name) in new[] { (Guid.Parse(Market), "Mercado"), (Guid.Parse(Leisure), "Lazer") })
        {
            foreach (var description in Blank.Concat(Filled))
            {
                var id = Guid.NewGuid();
                expected[id] = Blank.Contains(description) ? name : description!;
                await context.Database.ExecuteSqlAsync($"""
                    INSERT INTO "Transactions" ("Id", "Description", "Date", "Value", "CategoryId", "AccountId", "CreatedAt", "UpdatedAt")
                    VALUES ({id}, {description}, '2026-11-30 00:00:00+00', -10, {category}, '22222222-2222-2222-2222-222222222222', '2026-01-02 03:04:05.123456+00', '2026-02-03 04:05:06.654321+00')
                    """);
            }
        }

        return expected;
    }

    public record DescriptionRow(Guid Id, string? Description);

    private async Task<Dictionary<Guid, string?>> DescriptionsAsync(string timeZone) =>
        (await QueryAsync<DescriptionRow>(timeZone, """SELECT "Id", "Description" FROM "Transactions" """)).ToDictionary(row => row.Id, row => row.Description);

    private Task<List<string>> OtherColumnsButTheDescriptionAsync(string timeZone) => QueryAsync<string>(timeZone, """
        SELECT concat_ws('|', "Id", "Value", "CategoryId", "AccountId", "CreatedAt" AT TIME ZONE 'UTC', "UpdatedAt" AT TIME ZONE 'UTC') AS "Value"
        FROM "Transactions" ORDER BY "Id"
        """);

    private async Task<string> DescriptionNullableAsync(string timeZone) => Assert.Single(await QueryAsync<string>(timeZone, """
        SELECT is_nullable AS "Value" FROM information_schema.columns WHERE table_name = 'Transactions' AND column_name = 'Description'
        """));

    private Task InsertWithoutDescriptionAsync(string timeZone, Guid id) => ExecuteAsync(timeZone, $"""
        INSERT INTO "Transactions" ("Id", "Date", "Value", "CategoryId", "AccountId", "CreatedAt", "UpdatedAt")
        VALUES ('{id}', '2026-11-30', -10, '{Leisure}', '22222222-2222-2222-2222-222222222222', now(), now())
        """);

    [Theory]
    [InlineData("UTC")]
    [InlineData("America/Sao_Paulo")]
    public async Task Up_GivesTheNameOfTheCategoryToTheTransactionsWithNoDescription(string timeZone)
    {
        Assert.Equal(25, WhiteSpaces.Length);
        var expected = await AddDescribedAndUndescribedAsync(timeZone);
        var before = await OtherColumnsButTheDescriptionAsync(timeZone);

        await MigrateAsync(timeZone, null);

        Assert.Equal(expected.OrderBy(e => e.Key), (await DescriptionsAsync(timeZone)).OrderBy(e => e.Key)!);
        Assert.Equal(before, await OtherColumnsButTheDescriptionAsync(timeZone));
        Assert.Equal("NO", await DescriptionNullableAsync(timeZone));
        var exception = await Assert.ThrowsAsync<PostgresException>(() => InsertWithoutDescriptionAsync(timeZone, Guid.NewGuid()));
        Assert.Equal((PostgresErrorCodes.NotNullViolation, "Description"), (exception.SqlState, exception.ColumnName));
    }

    [Theory]
    [InlineData("UTC")]
    [InlineData("America/Sao_Paulo")]
    public async Task Down_AcceptsNoDescriptionAgainAndKeepsTheNames_AndUpWorksAgain(string timeZone)
    {
        var expected = await AddDescribedAndUndescribedAsync(timeZone);
        await MigrateAsync(timeZone, null);

        await MigrateAsync(timeZone, PreviousMigration);

        Assert.Equal("YES", await DescriptionNullableAsync(timeZone));
        Assert.Equal(expected.OrderBy(e => e.Key), (await DescriptionsAsync(timeZone)).OrderBy(e => e.Key)!);
        var id = Guid.NewGuid();
        await InsertWithoutDescriptionAsync(timeZone, id);

        await MigrateAsync(timeZone, null);

        expected[id] = "Lazer";
        Assert.Equal(expected.OrderBy(e => e.Key), (await DescriptionsAsync(timeZone)).OrderBy(e => e.Key)!);
        Assert.Equal("NO", await DescriptionNullableAsync(timeZone));
    }

    [Theory]
    [InlineData("UTC")]
    [InlineData("America/Sao_Paulo")]
    public async Task Up_FailingHalfway_ChangesNothingAndCanBeAppliedAgain(string timeZone)
    {
        var expected = await AddDescribedAndUndescribedAsync(timeZone);
        var descriptions = await DescriptionsAsync(timeZone);
        var history = await HistoryAsync(timeZone);
        // PostgreSQL refuses to change the type of a column a view uses.
        await ExecuteAsync(timeZone, """CREATE VIEW "TransactionDates" AS SELECT "Date" FROM "Transactions" """);

        try
        {
            var exception = await Assert.ThrowsAsync<PostgresException>(() => MigrateAsync(timeZone, null));

            Assert.Equal(PostgresErrorCodes.FeatureNotSupported, exception.SqlState);
            Assert.Equal(descriptions.OrderBy(e => e.Key), (await DescriptionsAsync(timeZone)).OrderBy(e => e.Key));
            Assert.Equal("YES", await DescriptionNullableAsync(timeZone));
            Assert.Equal("timestamp with time zone", await DateTypeAsync(timeZone));
            Assert.Equal(history, await HistoryAsync(timeZone));
        }
        finally
        {
            await ExecuteAsync(timeZone, """DROP VIEW "TransactionDates" """);
        }

        await MigrateAsync(timeZone, null);

        Assert.Equal(expected.OrderBy(e => e.Key), (await DescriptionsAsync(timeZone)).OrderBy(e => e.Key)!);
        Assert.Equal("date", await DateTypeAsync(timeZone));
    }

    private Task<List<string>> HistoryAsync(string timeZone) =>
        QueryAsync<string>(timeZone, """SELECT "MigrationId" AS "Value" FROM "__EFMigrationsHistory" ORDER BY "MigrationId" """);
}
