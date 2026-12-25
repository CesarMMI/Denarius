using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Denarius.Infrastructure.Persistence.Configurations;

/// <summary>
/// The common part of every layout, in <c>ImportLayouts</c>. Each format is a subclass in a table of its own (table per type),
/// and the fields are owned by the layout, in <c>ImportLayoutFields</c>.
/// </summary>
public class ImportLayoutConfiguration : IEntityTypeConfiguration<ImportLayout>
{
    private const int EnumMaxLength = 30;

    public void Configure(EntityTypeBuilder<ImportLayout> builder)
    {
        builder.UseTptMappingStrategy();
        builder.ToTable("ImportLayouts");

        builder.HasKey(l => l.Id);

        // Owned, and not a complex property as in the other entities: EF Core 10 cannot query a complex property of an entity
        // mapped with a table per type. The ordering by name runs in the database just the same.
        builder.OwnsOne(l => l.Name, name => name.Property(n => n.Value)
            .HasColumnName("Name")
            .HasMaxLength(Name.MaxLength)
            .IsRequired());
        builder.Navigation(l => l.Name).IsRequired();

        builder.Property(l => l.SkippedLines).IsRequired();
        builder.Property(l => l.HasHeader).IsRequired();
        builder.Property(l => l.InvertSign).IsRequired();

        // Deleting a category or an account clears the default of the layouts, in the database, and keeps the layouts.
        builder.HasOne<Category>()
            .WithMany()
            .HasForeignKey(l => l.DefaultCategoryId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasOne<Account>()
            .WithMany()
            .HasForeignKey(l => l.DefaultAccountId)
            .OnDelete(DeleteBehavior.SetNull);

        // The fields are replaced as a whole when a layout is edited, so they have no unique key on the position:
        // the domain keeps the positions apart, and the key is only the row's own.
        builder.OwnsMany(l => l.Fields, fields =>
        {
            fields.ToTable("ImportLayoutFields");
            fields.WithOwner().HasForeignKey("ImportLayoutId");
            fields.Property<int>("Id").ValueGeneratedOnAdd();
            fields.HasKey("Id");

            fields.Property(f => f.Position).IsRequired();
            fields.Property(f => f.Destination).HasConversion<string>().HasMaxLength(EnumMaxLength).IsRequired();
            fields.Property(f => f.DateFormat).HasConversion<string>().HasMaxLength(EnumMaxLength);
            fields.Property(f => f.ValueFormat).HasConversion<string>().HasMaxLength(EnumMaxLength);
        });

        builder.Property(l => l.CreatedAt).IsRequired();
        builder.Property(l => l.UpdatedAt).IsRequired();
    }
}
