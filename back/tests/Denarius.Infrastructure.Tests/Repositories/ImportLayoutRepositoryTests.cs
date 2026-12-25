using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Repositories;

public class ImportLayoutRepositoryTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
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

    private async Task<Category> AddCategoryAsync()
    {
        await using var context = fixture.CreateContext();
        var category = new Category(new Name("Mercado"), new Color("#FF0000"));
        context.Categories.Add(category);
        await context.SaveChangesAsync();

        return category;
    }

    private async Task<Account> AddAccountAsync()
    {
        await using var context = fixture.CreateContext();
        var account = new Account(new Name("Carteira"), new Color("#0000FF"));
        context.Accounts.Add(account);
        await context.SaveChangesAsync();

        return account;
    }

    private async Task<ImportLayout?> GetAsync(Guid id)
    {
        await using var context = fixture.CreateContext();
        return await new ImportLayoutRepository(context).GetByIdAsync(id);
    }

    private async Task<long> CountAsync(string table)
    {
        // Constant statements, one per table: a table name is not a parameter.
        var sql = table switch
        {
            "ImportLayouts" => """SELECT count(*) AS "Value" FROM "ImportLayouts" """,
            "DelimitedTextImportLayouts" => """SELECT count(*) AS "Value" FROM "DelimitedTextImportLayouts" """,
            "ImportLayoutFields" => """SELECT count(*) AS "Value" FROM "ImportLayoutFields" """,
            "Transactions" => """SELECT count(*) AS "Value" FROM "Transactions" """,
            "Categories" => """SELECT count(*) AS "Value" FROM "Categories" """,
            "Accounts" => """SELECT count(*) AS "Value" FROM "Accounts" """,
            _ => throw new ArgumentOutOfRangeException(nameof(table))
        };

        await using var context = fixture.CreateContext();
        return (await context.Database.SqlQueryRaw<long>(sql).ToListAsync()).Single();
    }

    private static IEnumerable<ImportLayoutField> ByPosition(ImportLayout layout) => layout.Fields.OrderBy(f => f.Position);

    [Fact]
    public async Task AddAsync_SavesTheLayoutWithItsOptionsAndFields_AndGetByIdAsyncReturnsThem()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var saved = await AddLayoutAsync("Banco", category.Id, account.Id, Reading("/", 6, 3, true, true));

        var layout = Assert.IsType<DelimitedTextImportLayout>(await GetAsync(saved.Id));

        Assert.NotEqual(Guid.Empty, layout.Id);
        Assert.Equal(saved.Id, layout.Id);
        Assert.Equal(saved.CreatedAt, layout.CreatedAt);
        Assert.Equal(saved.UpdatedAt, layout.UpdatedAt, TimeSpan.FromMilliseconds(1));
        Assert.Equal("Banco", layout.Name.Value);
        Assert.Equal(category.Id, layout.DefaultCategoryId);
        Assert.Equal(account.Id, layout.DefaultAccountId);
        Assert.Equal("/", layout.Separator);
        Assert.Equal(6, layout.ColumnCount);
        Assert.Equal(3, layout.SkippedLines);
        Assert.True(layout.HasHeader);
        Assert.True(layout.InvertSign);
        Assert.Equal(ImportFormat.DelimitedText, layout.Format);
        Assert.Equal(ByPosition(saved), ByPosition(layout));
        Assert.Equal(3, layout.Fields.Count);
    }

    [Fact]
    public async Task AddAsync_WithoutDefaults_RoundTripsThem()
    {
        var saved = await AddLayoutAsync("Mínimo", reading: Reading("\t", 3, 0, false, false,
            [new(1, ImportFieldDestination.Date, ImportDateFormat.YearMonthDay), new(2, ImportFieldDestination.Value, valueFormat: ImportValueFormat.DotDecimal), new(3, ImportFieldDestination.Description)]));

        var layout = Assert.IsType<DelimitedTextImportLayout>(await GetAsync(saved.Id));

        Assert.Null(layout.DefaultCategoryId);
        Assert.Null(layout.DefaultAccountId);
        Assert.Equal("\t", layout.Separator);
        Assert.False(layout.HasHeader);
        Assert.False(layout.InvertSign);
        Assert.Equal(
            [new ImportLayoutField(1, ImportFieldDestination.Date, ImportDateFormat.YearMonthDay), new ImportLayoutField(2, ImportFieldDestination.Value, valueFormat: ImportValueFormat.DotDecimal), new ImportLayoutField(3, ImportFieldDestination.Description)],
            ByPosition(layout));
    }

    [Fact]
    public async Task AddAsync_AnEmojiSeparator_RoundTrips()
    {
        var saved = await AddLayoutAsync("Emoji", reading: Reading("😀"));

        var layout = Assert.IsType<DelimitedTextImportLayout>(await GetAsync(saved.Id));

        Assert.Equal("😀", layout.Separator);
    }

    [Fact]
    public async Task GetByIdAsync_AnUnknownId_ReturnsNull()
    {
        Assert.Null(await GetAsync(Guid.NewGuid()));
    }

    [Fact]
    public async Task AddAsync_SavesTheEnumsAsText()
    {
        await AddLayoutAsync("Texto");
        await using var context = fixture.CreateContext();

        var destinations = await context.Database
            .SqlQueryRaw<string>("""SELECT "Destination" AS "Value" FROM "ImportLayoutFields" ORDER BY "Destination" """)
            .ToListAsync();

        Assert.Equal(["Date", "Description", "Value"], destinations);
    }

    [Fact]
    public async Task AddAsync_TwoLayoutsWithTheSameName_AreBothSaved()
    {
        await AddLayoutAsync("Banco");
        await AddLayoutAsync("Banco");

        Assert.Equal(2, await CountAsync("ImportLayouts"));
    }

    [Fact]
    public async Task SaveChanges_ChangingTheNameTheSeparatorAndTheFields_ReplacesTheOldOnes()
    {
        var category = await AddCategoryAsync();
        var saved = await AddLayoutAsync("Cartão", category.Id);
        var newFields = new ImportLayoutField[]
        {
            new(2, ImportFieldDestination.Date, ImportDateFormat.YearMonthDay),
            new(3, ImportFieldDestination.Value, valueFormat: ImportValueFormat.DotDecimal),
            new(4, ImportFieldDestination.Description)
        };

        await using (var context = fixture.CreateContext())
        {
            var repository = new ImportLayoutRepository(context);
            var layout = (await repository.GetByIdAsync(saved.Id))!;
            layout.Update(new Name("Fatura"), null, null, Reading(",", 4, 0, false, true, newFields));
            await context.SaveChangesAsync();
        }

        var updated = Assert.IsType<DelimitedTextImportLayout>(await GetAsync(saved.Id));
        Assert.Equal("Fatura", updated.Name.Value);
        Assert.Null(updated.DefaultCategoryId);
        Assert.Equal(",", updated.Separator);
        Assert.Equal(4, updated.ColumnCount);
        Assert.Equal(0, updated.SkippedLines);
        Assert.False(updated.HasHeader);
        Assert.True(updated.InvertSign);
        Assert.Equal(newFields, ByPosition(updated));
        Assert.Equal(3, await CountAsync("ImportLayoutFields"));
        Assert.Equal(1, await CountAsync("ImportLayouts"));
        Assert.Equal(1, await CountAsync("DelimitedTextImportLayouts"));
        Assert.True(updated.UpdatedAt > saved.UpdatedAt);
    }

    [Fact]
    public async Task SaveChanges_KeepingThePositionsOfTheFields_ReplacesThem()
    {
        var saved = await AddLayoutAsync("Banco");
        var newFields = new ImportLayoutField[]
        {
            new(1, ImportFieldDestination.Date, ImportDateFormat.MonthDayYear),
            new(2, ImportFieldDestination.Value, valueFormat: ImportValueFormat.DotDecimal),
            new(3, ImportFieldDestination.Description)
        };

        await using (var context = fixture.CreateContext())
        {
            var repository = new ImportLayoutRepository(context);
            var layout = (await repository.GetByIdAsync(saved.Id))!;
            layout.Update(new Name("Banco"), null, null, Reading(fields: newFields));
            await context.SaveChangesAsync();
        }

        Assert.Equal(newFields, ByPosition((await GetAsync(saved.Id))!));
        Assert.Equal(3, await CountAsync("ImportLayoutFields"));
    }

    [Fact]
    public async Task DeleteAsync_RemovesTheLayoutItsFormatRowAndItsFields_AndTouchesNoTransaction()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        await using (var context = fixture.CreateContext())
        {
            context.Transactions.Add(new Transaction(new Description("Compra"), new DateOnly(2026, 9, 1), new Money(-10m), category.Id, account.Id));
            await context.SaveChangesAsync();
        }

        var saved = await AddLayoutAsync("Banco", category.Id, account.Id);
        var other = await AddLayoutAsync("Cartão");

        await using (var context = fixture.CreateContext())
        {
            var repository = new ImportLayoutRepository(context);
            await repository.DeleteAsync((await repository.GetByIdAsync(saved.Id))!);
            await context.SaveChangesAsync();
        }

        Assert.Null(await GetAsync(saved.Id));
        Assert.NotNull(await GetAsync(other.Id));
        Assert.Equal(1, await CountAsync("ImportLayouts"));
        Assert.Equal(1, await CountAsync("DelimitedTextImportLayouts"));
        Assert.Equal(3, await CountAsync("ImportLayoutFields"));
        Assert.Equal(1, await CountAsync("Transactions"));
        Assert.Equal(1, await CountAsync("Categories"));
        Assert.Equal(1, await CountAsync("Accounts"));
    }

    [Fact]
    public async Task DeletingTheDefaultCategory_KeepsTheLayoutWithoutIt()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var saved = await AddLayoutAsync("Banco", category.Id, account.Id);

        await using (var context = fixture.CreateContext())
        {
            context.Categories.Remove((await context.Categories.FindAsync(category.Id))!);
            await context.SaveChangesAsync();
        }

        var layout = await GetAsync(saved.Id);
        Assert.NotNull(layout);
        Assert.Null(layout.DefaultCategoryId);
        Assert.Equal(account.Id, layout.DefaultAccountId);
        Assert.Equal(3, layout.Fields.Count);
    }

    [Fact]
    public async Task DeletingTheDefaultAccount_KeepsTheLayoutWithoutIt()
    {
        var category = await AddCategoryAsync();
        var account = await AddAccountAsync();
        var saved = await AddLayoutAsync("Banco", category.Id, account.Id);

        await using (var context = fixture.CreateContext())
        {
            context.Accounts.Remove((await context.Accounts.FindAsync(account.Id))!);
            await context.SaveChangesAsync();
        }

        var layout = await GetAsync(saved.Id);
        Assert.NotNull(layout);
        Assert.Null(layout.DefaultAccountId);
        Assert.Equal(category.Id, layout.DefaultCategoryId);
    }

    [Fact]
    public async Task AddAsync_ADefaultThatDoesNotExist_IsRefusedByTheDatabase()
    {
        await Assert.ThrowsAnyAsync<Exception>(() => AddLayoutAsync("Banco", Guid.NewGuid()));
        await Assert.ThrowsAnyAsync<Exception>(() => AddLayoutAsync("Banco", accountId: Guid.NewGuid()));
    }

    [Fact]
    public async Task ListAsync_OrdersByNameInBrazilianPortugueseOrder()
    {
        await AddLayoutAsync("Cartão");
        await AddLayoutAsync("árvore");
        await AddLayoutAsync("Banco");
        await using var context = fixture.CreateContext();

        var page = await new ImportLayoutRepository(context).ListAsync(AllItems);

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

        var page = await new ImportLayoutRepository(context).ListAsync(AllItems);

        var firstTwo = new[] { first.Id, tied.Id }.Order().ToArray();
        Assert.Equal([firstTwo[0], firstTwo[1], second.Id], page.Items.Select(l => l.Id));
    }

    [Fact]
    public async Task ListAsync_ReturnsTheFieldsOfEveryLayout()
    {
        await AddLayoutAsync("Banco");
        await AddLayoutAsync("Cartão", reading: Reading(fields: [new(2, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear), new(4, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal), new(5, ImportFieldDestination.Description)]));
        await using var context = fixture.CreateContext();

        var page = await new ImportLayoutRepository(context).ListAsync(AllItems);

        Assert.Equal([[1, 2, 3], [2, 4, 5]], page.Items.Select(l => ByPosition(l).Select(field => field.Position).ToArray()));
        Assert.All(page.Items, l => Assert.IsType<DelimitedTextImportLayout>(l));
    }

    [Fact]
    public async Task ListAsync_Paginates_AndCountsTheWholeList()
    {
        foreach (var name in new[] { "E", "C", "A", "D", "B" })
            await AddLayoutAsync(name);

        await using var context = fixture.CreateContext();
        var repository = new ImportLayoutRepository(context);

        var second = await repository.ListAsync(new Page(2, 2));
        var last = await repository.ListAsync(new Page(3, 2));
        var beyond = await repository.ListAsync(new Page(4, 2));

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

        var page = await new ImportLayoutRepository(context).ListAsync(AllItems);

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

        var page = await new ImportLayoutRepository(context).ListAsync(new Page(1, 2));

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

        _ = (await new ImportLayoutRepository(context).ListAsync(AllItems)).Items.ToList();

        Assert.Empty(context.ChangeTracker.Entries());
    }

    [Fact]
    public async Task GetByIdAsync_RowThatBreaksARuleOfTheEntity_ReturnsItAsSaved()
    {
        var added = await AddLayoutAsync("Banco");
        var updatedAt = Utc(2026, 2, 3);
        await using (var setup = fixture.CreateContext())
            await setup.Database.ExecuteSqlAsync($"""UPDATE "ImportLayouts" SET "Name" = '  ', "UpdatedAt" = {updatedAt} WHERE "Id" = {added.Id}""");

        await using var context = fixture.CreateContext();
        var saved = Assert.IsType<DelimitedTextImportLayout>(await new ImportLayoutRepository(context).GetByIdAsync(added.Id));

        Assert.Equal(added.Id, saved.Id);
        Assert.Equal("  ", saved.Name.Value);
        Assert.Equal(added.Separator, saved.Separator);
        Assert.Equal(added.ColumnCount, saved.ColumnCount);
        Assert.Equal(added.Fields.Count, saved.Fields.Count);
        Assert.Equal(added.CreatedAt, saved.CreatedAt);
        Assert.Equal(updatedAt, saved.UpdatedAt);
    }
}
