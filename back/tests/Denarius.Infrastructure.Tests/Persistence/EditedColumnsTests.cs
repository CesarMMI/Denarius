using System.Text.RegularExpressions;
using Denarius.Application;
using Denarius.Application.Accounts.Update;
using Denarius.Application.Categories.Update;
using Denarius.Application.Imports;
using Denarius.Application.Imports.Layouts.Update;
using Denarius.Application.Transactions.Update;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Persistence;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using DomainDateFormat = Denarius.Domain.Imports.ImportDateFormat;
using DomainDestination = Denarius.Domain.Imports.ImportFieldDestination;
using DomainValueFormat = Denarius.Domain.Imports.ImportValueFormat;

namespace Denarius.Infrastructure.Tests.Persistence;

/// <summary>The real use cases against the database: an edit writes the columns that changed, and only them.</summary>
public partial class EditedColumnsTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>
{
    private static readonly DateOnly Day = new(2026, 3, 1);

    /// <summary>The day as a consumer sends it.</summary>
    private static DateTimeOffset Sent(DateOnly day) => new(day.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);

    /// <summary>The columns each UPDATE command writes, by table.</summary>
    private static Dictionary<string, string[]> UpdatedColumns(IEnumerable<string> commands) =>
        commands
            .SelectMany(c => UpdateCommand().Matches(c))
            .ToDictionary(m => m.Groups["table"].Value, m => AssignedColumn().Matches(m.Groups["set"].Value).Select(c => c.Groups[1].Value).Order().ToArray());

    [GeneratedRegex("""UPDATE "(?<table>\w+)" SET (?<set>.*?)\s+WHERE""", RegexOptions.Singleline)]
    private static partial Regex UpdateCommand();

    [GeneratedRegex("""
        "(\w+)" =
        """)]
    private static partial Regex AssignedColumn();

    private async Task SaveAsync(params object[] entities)
    {
        await using var context = fixture.CreateContext();
        context.AddRange(entities);
        await context.SaveChangesAsync();
    }

    /// <summary>Runs the use case with the real repositories and returns the columns it updated.</summary>
    private async Task<Dictionary<string, string[]>> RunAsync<TUseCase>(Func<TUseCase, Task> execute) where TUseCase : notnull
    {
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);
        var services = new ServiceCollection().AddApplication();
        services.AddScoped<IAccountRepository>(_ => new AccountRepository(context));
        services.AddScoped<ICategoryRepository>(_ => new CategoryRepository(context));
        services.AddScoped<ITransactionRepository>(_ => new TransactionRepository(context));
        services.AddScoped<IImportLayoutRepository>(_ => new ImportLayoutRepository(context));
        services.AddScoped<IUnitOfWork>(_ => new UnitOfWork(context));
        await using var provider = services.BuildServiceProvider();
        await using var scope = provider.CreateAsyncScope();

        await execute(scope.ServiceProvider.GetRequiredService<TUseCase>());

        return UpdatedColumns(commands);
    }

    private async Task<T> ReadAsync<T>(Guid id) where T : Entity
    {
        await using var context = fixture.CreateContext();
        return await context.Set<T>().AsNoTracking().SingleAsync(e => e.Id == id);
    }

    [Theory]
    [InlineData("Banco", "#0000FF", "Name")]
    [InlineData("Carteira", "#00FF00", "Color")]
    public async Task UpdateAccount_WritesOnlyWhatChanged(string name, string color, string column)
    {
        var account = new Account(new Name("Carteira"), new Color("#0000FF"));
        await SaveAsync(account);

        var updated = await RunAsync<IUpdateAccountUseCase>(u => u.Execute(new UpdateAccountInput(name, color) { Id = account.Id }));

        Assert.Equal([column, "UpdatedAt"], Assert.Single(updated).Value);
        var saved = await ReadAsync<Account>(account.Id);
        Assert.Equal((name, color), (saved.Name.Value, saved.Color.HexCode));
        Assert.True(saved.UpdatedAt > saved.CreatedAt);
    }

    [Theory]
    [InlineData("Lazer", "#0000FF", "Name")]
    [InlineData("Mercado", "#00FF00", "Color")]
    public async Task UpdateCategory_WritesOnlyWhatChanged(string name, string color, string column)
    {
        var category = new Category(new Name("Mercado"), new Color("#0000FF"));
        await SaveAsync(category);

        var updated = await RunAsync<IUpdateCategoryUseCase>(u => u.Execute(new UpdateCategoryInput(name, color) { Id = category.Id }));

        Assert.Equal([column, "UpdatedAt"], Assert.Single(updated).Value);
        var saved = await ReadAsync<Category>(category.Id);
        Assert.Equal((name, color), (saved.Name.Value, saved.Color.HexCode));
        Assert.True(saved.UpdatedAt > saved.CreatedAt);
    }

    [Fact]
    public async Task UpdateTransaction_ChangingTheValue_WritesOnlyTheValue()
    {
        var (transaction, category, account) = await AddTransactionAsync();

        var updated = await RunAsync<IUpdateTransactionUseCase>(u => u.Execute(new UpdateTransactionInput("Compra", Sent(Day), -20m, category.Id, account.Id) { Id = transaction.Id }));

        Assert.Equal(["UpdatedAt", "Value"], Assert.Single(updated).Value);
        Assert.Equal(-20m, (await ReadAsync<Transaction>(transaction.Id)).Value.Amount);
    }

    [Fact]
    public async Task UpdateTransaction_ChangingTheDescription_WritesOnlyTheDescription()
    {
        var (transaction, category, account) = await AddTransactionAsync();

        var updated = await RunAsync<IUpdateTransactionUseCase>(u => u.Execute(new UpdateTransactionInput("Feira", Sent(Day), -10m, category.Id, account.Id) { Id = transaction.Id }));

        Assert.Equal(["Description", "UpdatedAt"], Assert.Single(updated).Value);
        Assert.Equal("Feira", (await ReadAsync<Transaction>(transaction.Id)).Description.Value);
    }

    [Fact]
    public async Task UpdateTransaction_ChangingEverything_WritesEveryFieldAndNotTheCreationTime()
    {
        var (transaction, _, _) = await AddTransactionAsync();
        var category = new Category(new Name("Lazer"), new Color("#00FF00"));
        var account = new Account(new Name("Banco"), new Color("#00FF00"));
        await SaveAsync(category, account);

        var updated = await RunAsync<IUpdateTransactionUseCase>(u => u.Execute(new UpdateTransactionInput("Cinema", Sent(Day.AddDays(1)), 30m, category.Id, account.Id) { Id = transaction.Id }));

        Assert.Equal(["AccountId", "CategoryId", "Date", "Description", "UpdatedAt", "Value"], Assert.Single(updated).Value);
        var saved = await ReadAsync<Transaction>(transaction.Id);
        Assert.Equal(("Cinema", Day.AddDays(1), 30m, category.Id, account.Id), (saved.Description.Value, saved.Date, saved.Value.Amount, saved.CategoryId, saved.AccountId));
    }

    [Fact]
    public async Task UpdateImportLayout_ChangingTheSkippedLinesAndAField_WritesOnlyWhatChangedAndReplacesTheFields()
    {
        var layout = new DelimitedTextImportLayout(new Name("Banco"), null, null, new DelimitedTextReading(";", 3, 0, true, false,
        [
            new(1, DomainDestination.Date, DomainDateFormat.DayMonthYear),
            new(2, DomainDestination.Value, valueFormat: DomainValueFormat.CommaDecimal),
            new(3, DomainDestination.Description)
        ]));
        await SaveAsync(layout);
        var reading = new ImportReadingInput(Application.Imports.ImportFormat.DelimitedText, new DelimitedTextOptionsInput(";", 3), 4, true, false,
        [
            new(1, Application.Imports.ImportFieldDestination.Date, Application.Imports.ImportDateFormat.DayMonthYear),
            new(3, Application.Imports.ImportFieldDestination.Value, ValueFormat: Application.Imports.ImportValueFormat.DotDecimal),
            new(2, Application.Imports.ImportFieldDestination.Description)
        ]);

        var updated = await RunAsync<IUpdateImportLayoutUseCase>(u => u.Execute(new UpdateImportLayoutInput("Banco", null, null, reading) { Id = layout.Id }));

        Assert.Equal(["SkippedLines", "UpdatedAt"], Assert.Single(updated).Value);
        var saved = Assert.IsType<DelimitedTextImportLayout>(await ReadAsync<ImportLayout>(layout.Id));
        Assert.Equal(("Banco", ";", 3, 4), (saved.Name.Value, saved.Separator, saved.ColumnCount, saved.SkippedLines));
        Assert.Equal(
            [new(1, DomainDestination.Date, DomainDateFormat.DayMonthYear), new(2, DomainDestination.Description), new(3, DomainDestination.Value, valueFormat: DomainValueFormat.DotDecimal)],
            saved.Fields.OrderBy(f => f.Position));
    }

    private async Task<(Transaction, Category, Account)> AddTransactionAsync()
    {
        var category = new Category(new Name("Mercado"), new Color("#FF0000"));
        var account = new Account(new Name("Carteira"), new Color("#0000FF"));
        var transaction = new Transaction(new Description("Compra"), Day, new Money(-10m), category.Id, account.Id);
        await SaveAsync(category, account, transaction);

        return (transaction, category, account);
    }
}
