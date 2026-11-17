using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Testcontainers.PostgreSql;

namespace Denarius.Infrastructure.Tests.Listing;

/// <summary>A row used only by the tests of the shared listing pieces, so they do not depend on any domain entity.</summary>
public class ListingItem
{
    public Guid Id { get; init; } = Guid.NewGuid();

    /// <summary>Each test writes its rows under its own group and reads only them.</summary>
    public required string Group { get; init; }

    public string Name { get; init; } = string.Empty;

    public int Value { get; init; }
}

public class ListingDbContext(DbContextOptions<ListingDbContext> options) : DbContext(options)
{
    public DbSet<ListingItem> Items => Set<ListingItem>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // The same collation the application declares, so the alphabetical order is the one the lists use.
        modelBuilder.HasCollation(DenariusDbContext.PortugueseCollation, locale: "pt-BR", provider: "icu", deterministic: true);
        modelBuilder.Entity<ListingItem>().HasKey(i => i.Id);
    }
}

/// <summary>A disposable PostgreSQL in Docker with the <see cref="ListingDbContext"/> schema, shared by the tests of a class.</summary>
public class ListingDbFixture : IAsyncLifetime
{
    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder("postgres:18.0").Build();

    public async Task InitializeAsync()
    {
        await _postgres.StartAsync();

        await using var context = CreateContext();
        await context.Database.EnsureCreatedAsync();
    }

    public Task DisposeAsync() => _postgres.DisposeAsync().AsTask();

    /// <param name="log">Receives the text of every SQL command the context executes, when given.</param>
    public ListingDbContext CreateContext(Action<string>? log = null)
    {
        var options = new DbContextOptionsBuilder<ListingDbContext>().UseNpgsql(_postgres.GetConnectionString());
        if (log is not null)
            options.LogTo(log, [RelationalEventId.CommandExecuted]);

        return new ListingDbContext(options.Options);
    }

    /// <summary>
    /// Saves <paramref name="items"/> one by one from the largest id to the smallest (PostgreSQL orders uuids as their text),
    /// so the order of the rows on disk is never the order of the ids, and returns their group.
    /// </summary>
    public async Task<string> SeedAsync(IEnumerable<ListingItem> items)
    {
        var list = items.ToList();
        foreach (var item in list.OrderByDescending(i => i.Id.ToString(), StringComparer.Ordinal))
        {
            await using var context = CreateContext();
            context.Items.Add(item);
            await context.SaveChangesAsync();
        }

        return list[0].Group;
    }
}
