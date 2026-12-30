using System.Globalization;
using System.Text;
using System.Text.Json;
using Denarius.Application;
using Denarius.Application.Accounts.List;
using Denarius.Application.Categories.List;
using Denarius.Application.Imports.Preview;
using Denarius.Application.Reports;
using Denarius.Application.Transactions.Create;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Imports;
using Denarius.Infrastructure.Persistence;
using Denarius.Infrastructure.Queries;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using AppImports = Denarius.Application.Imports;

namespace Denarius.Infrastructure.Tests.Persistence;

/// <summary>
/// The real use cases against the database: deleting with transactions, all or nothing, also with other operations at the same
/// time. This part is the setup; the tests are in the other parts of the class. Every test starts with an empty database.
/// </summary>
public partial class DeleteWithTransactionsTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    private static readonly DateOnly Today = new(2026, 9, 15);

    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(30);

    public async Task InitializeAsync()
    {
        await using var context = fixture.CreateContext();
        // CASCADE takes the tables of the layout formats and their fields.
        await context.Database.ExecuteSqlAsync($"""TRUNCATE "Transactions", "ImportLayouts", "Accounts", "Categories" CASCADE""");
    }

    public Task DisposeAsync() => Task.CompletedTask;

    /// <summary>The day as a consumer sends it.</summary>
    private static DateTimeOffset Sent(DateOnly day) => new(day.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);

    private static Account NewAccount(string name) => new(new Name(name), new Color("#0000FF"));

    private static Category NewCategory(string name) => new(new Name(name), new Color("#FF0000"));

    private static Transaction NewTransaction(Account account, Category category, decimal value, DateOnly? date = null, string description = "Compra") =>
        new(new Description(description), date ?? Today, new Money(value), category.Id, account.Id);

    private static ImportLayout NewLayout(string name, Category? category = null, Account? account = null) =>
        new DelimitedTextImportLayout(new Name(name), category?.Id, account?.Id, new DelimitedTextReading(";", 3, 0, true, false,
        [
            new(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear),
            new(2, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal),
            new(3, ImportFieldDestination.Description)
        ]));

    private async Task SaveAsync(params object[] entities)
    {
        await using var context = fixture.CreateContext();
        context.AddRange(entities);
        await context.SaveChangesAsync();
    }

    private static ServiceProvider Services(DenariusDbContext context, Func<IUnitOfWork, IUnitOfWork>? wrap = null)
    {
        var services = new ServiceCollection().AddSingleton<TimeProvider>(new FixedTimeProvider(Today)).AddApplication();
        services.AddScoped<IAccountRepository>(_ => new AccountRepository(context));
        services.AddScoped<ICategoryRepository>(_ => new CategoryRepository(context));
        services.AddScoped<ITransactionRepository>(_ => new TransactionRepository(context));
        services.AddScoped<IAccountQueries>(_ => new AccountQueries(context));
        services.AddScoped<ICategoryQueries>(_ => new CategoryQueries(context));
        services.AddScoped<IReportQueries>(_ => new ReportQueries(context));
        services.AddSingleton<IDelimitedTextReader, DelimitedTextReader>();
        services.AddScoped<IImportLayoutRepository>(_ => new ImportLayoutRepository(context));
        services.AddScoped<IUnitOfWork>(_ => wrap is null ? new UnitOfWork(context) : wrap(new UnitOfWork(context)));
        return services.BuildServiceProvider();
    }

    /// <summary>Runs a use case in a context of its own, as a request does.</summary>
    private async Task<TOutput> RunAsync<TUseCase, TOutput>(Func<TUseCase, Task<TOutput>> execute, Func<IUnitOfWork, IUnitOfWork>? wrap = null) where TUseCase : notnull
    {
        await using var context = fixture.CreateContext();
        await using var provider = Services(context, wrap);
        await using var scope = provider.CreateAsyncScope();

        return await execute(scope.ServiceProvider.GetRequiredService<TUseCase>());
    }

    private Task RunAsync<TUseCase>(Func<TUseCase, Task> execute, Func<IUnitOfWork, IUnitOfWork>? wrap = null) where TUseCase : notnull =>
        RunAsync<TUseCase, bool>(async useCase =>
        {
            await execute(useCase);
            return true;
        }, wrap);

    /// <summary>Every row of the four tables, with every column the use cases could change.</summary>
    private async Task<string> SnapshotAsync()
    {
        await using var context = fixture.CreateContext();
        var accounts = await context.Set<Account>().AsNoTracking().OrderBy(a => a.Id).ToListAsync();
        var categories = await context.Set<Category>().AsNoTracking().OrderBy(c => c.Id).ToListAsync();
        var transactions = await context.Set<Transaction>().AsNoTracking().OrderBy(t => t.Id).ToListAsync();
        var layouts = await context.Set<ImportLayout>().AsNoTracking().OrderBy(l => l.Id).ToListAsync();

        return JsonSerializer.Serialize(new
        {
            Accounts = accounts.Select(a => new { a.Id, a.CreatedAt, a.UpdatedAt, Name = a.Name.Value, a.Color.HexCode }),
            Categories = categories.Select(c => new { c.Id, c.CreatedAt, c.UpdatedAt, Name = c.Name.Value, c.Color.HexCode }),
            Transactions = transactions.Select(t => new { t.Id, t.CreatedAt, t.UpdatedAt, Description = t.Description.Value, t.Date, t.Value.Amount, t.CategoryId, t.AccountId }),
            Layouts = layouts.Select(l => new { l.Id, l.CreatedAt, l.UpdatedAt, Name = l.Name.Value, l.DefaultCategoryId, l.DefaultAccountId })
        });
    }

    private async Task<List<Transaction>> TransactionsAsync()
    {
        await using var context = fixture.CreateContext();
        return await context.Set<Transaction>().AsNoTracking().OrderBy(t => t.Id).ToListAsync();
    }

    private async Task<List<T>> AllAsync<T>() where T : Entity
    {
        await using var context = fixture.CreateContext();
        return await context.Set<T>().AsNoTracking().OrderBy(e => e.Id).ToListAsync();
    }

    public enum Choice
    {
        None,
        Delete,
        Move
    }

    private Task<ListAccountsOutput> ListAccountsAsync() =>
        RunAsync<IListAccountsUseCase, ListAccountsOutput>(u => u.Execute(new ListAccountsInput()));

    /// <summary>The possible duplicates of these transactions, read from a file with one line for each, with this account.</summary>
    private async Task<IReadOnlyList<Guid>> DuplicatesAsync(Account account, params Transaction[] candidates)
    {
        var file = string.Join('\n', candidates.Select(t => string.Create(CultureInfo.InvariantCulture, $"{t.Date:yyyy-MM-dd};Linha;{t.Value.Amount}")));
        var reading = new AppImports.ImportReadingInput(
            AppImports.ImportFormat.DelimitedText,
            new AppImports.DelimitedTextOptionsInput(";", 3),
            SkippedLines: 0,
            HasHeader: false,
            InvertSign: false,
            [
                new(1, AppImports.ImportFieldDestination.Date, DateFormat: AppImports.ImportDateFormat.YearMonthDay),
                new(2, AppImports.ImportFieldDestination.Description),
                new(3, AppImports.ImportFieldDestination.Value, ValueFormat: AppImports.ImportValueFormat.DotDecimal)
            ]);

        var output = await RunAsync<IPreviewImportUseCase, PreviewImportOutput>(u =>
            u.Execute(new PreviewImportInput(new MemoryStream(Encoding.UTF8.GetBytes(file)), reading, account.Id)));

        // A line that could not be read would never be pointed out, and the test would pass for the wrong reason.
        Assert.Equal(candidates.Select(t => ((DateOnly?)t.Date, (decimal?)t.Value.Amount)), output.Lines.Select(l => (l.Date, l.Value)));
        return output.Lines.Where(l => l.DuplicateOf is not null).Select(l => l.DuplicateOf!.TransactionId).ToList();
    }

    /// <summary>The saved layout, whose update time a deletion does not change.</summary>
    private async Task<ImportLayout> UntouchedAsync(ImportLayout layout)
    {
        var saved = (await AllAsync<ImportLayout>()).Single(l => l.Id == layout.Id);
        // A layout never edited was last updated when it was created; the database keeps microseconds.
        Assert.Equal(saved.CreatedAt, saved.UpdatedAt);
        return saved;
    }

    private static CreateTransactionInput NewIn(Account account, Category category) =>
        new("Nova", Sent(Today), -1m, category.Id, account.Id);

    private static List<(Guid, Guid)> Placement(IEnumerable<(Guid Transaction, Guid Account)> places) =>
        places.OrderBy(p => p.Transaction).ToList();

    /// <summary>
    /// Starts a deletion and parks it after its work, before the commit. <paramref name="deletion"/> receives what wraps the unit
    /// of work of its use case.
    /// </summary>
    private static async Task<Parked> ParkAsync(Func<Func<IUnitOfWork, IUnitOfWork>, Task> deletion)
    {
        var reached = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var running = deletion(inner => new InterruptedUnitOfWork(inner, async () =>
        {
            reached.SetResult();
            await release.Task;
        }));

        var first = await Task.WhenAny(reached.Task, running).WaitAsync(Patience);
        if (first == running)
        {
            await running;
            Assert.Fail("The deletion ended without reaching the point where it would be parked.");
        }

        return new Parked(running, release);
    }

    /// <summary>Runs a use case inside a database transaction that stays open until the commit of the returned value.</summary>
    private async Task<Held> HoldAsync<TUseCase>(Func<TUseCase, Task> execute) where TUseCase : notnull
    {
        var context = fixture.CreateContext();
        var transaction = await context.Database.BeginTransactionAsync();
        var held = new Held(context, transaction);

        try
        {
            await using var provider = Services(context);
            await using var scope = provider.CreateAsyncScope();
            await execute(scope.ServiceProvider.GetRequiredService<TUseCase>()).WaitAsync(Patience);

            return held;
        }
        catch
        {
            // Otherwise the open transaction would keep its locks, and the next test would fail for no reason of its own.
            await held.DisposeAsync();
            throw;
        }
    }

    /// <summary>
    /// Returns when this many sessions of the database are waiting for a lock; fails if the operation ends or the time runs out first.
    /// </summary>
    private async Task WaitUntilBlockedAsync(Task operation, int sessions = 1)
    {
        await using var context = fixture.CreateContext();
        var limit = DateTime.UtcNow + TimeSpan.FromSeconds(10);

        while (DateTime.UtcNow < limit)
        {
            var waiting = await context.Database
                .SqlQuery<int>($"""SELECT count(*)::int AS "Value" FROM pg_stat_activity WHERE wait_event_type = 'Lock'""")
                .SingleAsync();
            if (waiting >= sessions)
                return;

            if (operation.IsCompleted)
                Assert.Fail($"The other operation did not wait: {operation.Exception?.GetBaseException().Message ?? "it ended"}");

            await Task.Delay(20);
        }

        Assert.Fail("The other operation never waited for a lock.");
    }

    /// <summary>How the operation ended: <c>null</c> when it worked.</summary>
    private static Task<Exception?> OutcomeAsync(Task operation) => Record.ExceptionAsync(() => operation.WaitAsync(Patience));

    private sealed class Parked(Task running, TaskCompletionSource release) : IAsyncDisposable
    {
        /// <summary>Lets the deletion commit and returns how it ended.</summary>
        public Task<Exception?> ReleaseAsync()
        {
            release.TrySetResult();
            return OutcomeAsync(running);
        }

        public async ValueTask DisposeAsync() => await ReleaseAsync();
    }

    private sealed class Held(DenariusDbContext context, Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction transaction) : IAsyncDisposable
    {
        public Task CommitAsync() => transaction.CommitAsync();

        public async ValueTask DisposeAsync()
        {
            await transaction.DisposeAsync();
            await context.DisposeAsync();
        }
    }

    /// <summary>The real unit of work, with <paramref name="beforeCommit"/> run at the end of the work, inside the transaction.</summary>
    private sealed class InterruptedUnitOfWork(IUnitOfWork inner, Func<Task> beforeCommit) : IUnitOfWork
    {
        public Task SaveChangesAsync() => inner.SaveChangesAsync();

        public Task ExecuteInTransactionAsync(Func<Task> work) => inner.ExecuteInTransactionAsync(async () =>
        {
            await work();
            await beforeCommit();
        });
    }

    private sealed class FixedTimeProvider(DateOnly today) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(today.ToDateTime(new TimeOnly(12, 0)), TimeSpan.Zero);
    }
}
