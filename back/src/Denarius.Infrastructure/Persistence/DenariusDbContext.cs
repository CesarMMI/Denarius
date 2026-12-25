using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Transactions;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Persistence;

public class DenariusDbContext(DbContextOptions<DenariusDbContext> options) : DbContext(options)
{
    /// <summary>The Brazilian Portuguese alphabetical order (accents and case only break ties), the same on any server.</summary>
    public const string PortugueseCollation = "pt_br_icu";

    static DenariusDbContext()
    {
        // By default Npgsql saves 9999-12-31 as infinity, and then the sums by year and month fail with
        // "integer out of range". The last day of the calendar is a day like any other.
        AppContext.SetSwitch("Npgsql.DisableDateTimeInfinityConversions", true);
    }

    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Transaction> Transactions => Set<Transaction>();
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<ImportLayout> ImportLayouts => Set<ImportLayout>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasPostgresExtension("unaccent");
        modelBuilder.HasCollation(PortugueseCollation, locale: "pt-BR", provider: "icu", deterministic: true);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(DenariusDbContext).Assembly);

        base.OnModelCreating(modelBuilder);
    }
}
