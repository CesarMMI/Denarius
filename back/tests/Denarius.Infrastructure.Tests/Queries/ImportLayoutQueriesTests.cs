using Denarius.Application.Shared;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using Denarius.Infrastructure.Queries;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Queries;

public class ImportLayoutQueriesTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    /// <summary>A page that fits every layout of these tests.</summary>
    private static readonly Page AllItems = new(1, Page.MaxSize);

    public async Task InitializeAsync()
    {
        await using var context = fixture.CreateContext();
        await context.Database.ExecuteSqlRawAsync("""TRUNCATE TABLE "ImportLayouts", "Transactions", "Categories", "Accounts" CASCADE""");
    }

    public Task DisposeAsync() => Task.CompletedTask;

    private static DateTime Utc(int year, int month, int day, int hour = 0, int minute = 0) =>
        new(year, month, day, hour, minute, 0, DateTimeKind.Utc);

    private static ImportLayoutField[] ThreeFields() =>
    [
        new(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear),
        new(3, ImportFieldDestination.Description),
        new(2, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal)
    ];

    private static DelimitedTextReading Reading(string separator = ";", int columnCount = 5, int skippedLines = 2, bool hasHeader = true, bool invertSign = false, ImportLayoutField[]? fields = null) =>
        new(separator, columnCount, skippedLines, hasHeader, invertSign, fields ?? ThreeFields());

    private int _created;

    /// <summary>Adds a layout created after the ones before it.</summary>
    private async Task<DelimitedTextImportLayout> AddLayoutAsync(string name, Guid? categoryId = null, Guid? accountId = null, DelimitedTextReading? reading = null)
    {
        await using var context = fixture.CreateContext();
        var layout = new DelimitedTextImportLayout(new Name(name), categoryId, accountId, reading ?? Reading()) { CreatedAt = Utc(2026, 1, 1).AddMinutes(_created++) };
        await new ImportLayoutRepository(context).AddAsync(layout);
        await context.SaveChangesAsync();

        return layout;
    }

    private static IEnumerable<ImportLayoutField> ByPosition(ImportLayout layout) => layout.Fields.OrderBy(f => f.Position);

    [Fact]
    public async Task ListAsync_OrdersByNameInBrazilianPortugueseOrder()
    {
        await AddLayoutAsync("Cartão");
        await AddLayoutAsync("árvore");
        await AddLayoutAsync("Banco");
        await using var context = fixture.CreateContext();

        var page = await new ImportLayoutQueries(context).ListAsync(AllItems);

        Assert.Equal(["árvore", "Banco", "Cartão"], page.Items.Select(l => l.Name.Value));
        Assert.Equal(3, page.Total);
    }

    [Fact]
    public async Task ListAsync_WithTheSameName_OrdersByCreationThenById()
    {
        var first = await AddLayoutAsync("Banco");
        var second = await AddLayoutAsync("Banco");
        await using var context = fixture.CreateContext();
        // Same creation time as the first: only the id can break this tie.
        var tied = new DelimitedTextImportLayout(new Name("Banco"), null, null, Reading()) { CreatedAt = first.CreatedAt };
        context.Add(tied);
        await context.SaveChangesAsync();

        var page = await new ImportLayoutQueries(context).ListAsync(AllItems);

        var firstTwo = new[] { first.Id, tied.Id }.Order().ToArray();
        Assert.Equal([firstTwo[0], firstTwo[1], second.Id], page.Items.Select(l => l.Id));
    }

    [Fact]
    public async Task ListAsync_ReturnsTheFieldsOfEveryLayout()
    {
        await AddLayoutAsync("Banco");
        await AddLayoutAsync("Cartão", reading: Reading(fields: [new(2, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear), new(4, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal), new(5, ImportFieldDestination.Description)]));
        await using var context = fixture.CreateContext();

        var page = await new ImportLayoutQueries(context).ListAsync(AllItems);

        Assert.Equal([[1, 2, 3], [2, 4, 5]], page.Items.Select(l => ByPosition(l).Select(field => field.Position).ToArray()));
        Assert.All(page.Items, l => Assert.IsType<DelimitedTextImportLayout>(l));
    }

    [Fact]
    public async Task ListAsync_Paginates_AndCountsTheWholeList()
    {
        foreach (var name in new[] { "E", "C", "A", "D", "B" })
            await AddLayoutAsync(name);

        await using var context = fixture.CreateContext();
        var queries = new ImportLayoutQueries(context);

        var second = await queries.ListAsync(new Page(2, 2));
        var last = await queries.ListAsync(new Page(3, 2));
        var beyond = await queries.ListAsync(new Page(4, 2));

        Assert.Equal(["C", "D"], second.Items.Select(l => l.Name.Value));
        Assert.Equal(5, second.Total);
        Assert.Equal(["E"], last.Items.Select(l => l.Name.Value));
        Assert.Empty(beyond.Items);
        Assert.Equal(5, beyond.Total);
    }

    [Fact]
    public async Task ListAsync_WithoutLayouts_ReturnsAnEmptyPage()
    {
        await using var context = fixture.CreateContext();

        var page = await new ImportLayoutQueries(context).ListAsync(AllItems);

        Assert.Empty(page.Items);
        Assert.Equal(0, page.Total);
    }

    [Fact]
    public async Task ListAsync_RunsTheCountAndThePageEachInOneCommand_WithTheFieldsInThePage()
    {
        await AddLayoutAsync("Banco");
        await AddLayoutAsync("Cartão");
        await AddLayoutAsync("Dinheiro");
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);

        var page = await new ImportLayoutQueries(context).ListAsync(new Page(1, 2));

        Assert.Equal(2, page.Items.Count);
        Assert.All(page.Items, l => Assert.Equal(3, l.Fields.Count));
        // The count, then the page with the order, the paging and the fields: no command per layout.
        Assert.Equal(2, commands.Count);
        Assert.Contains("ORDER BY", commands[1]);
        Assert.Contains("LIMIT", commands[1]);
        Assert.Contains("pt_br_icu", commands[1]);
    }

    [Fact]
    public async Task ListAsync_ReturnsTheLayoutsWithoutTrackingThem()
    {
        await AddLayoutAsync("Banco");
        await using var context = fixture.CreateContext();

        _ = (await new ImportLayoutQueries(context).ListAsync(AllItems)).Items.ToList();

        Assert.Empty(context.ChangeTracker.Entries());
    }
}
