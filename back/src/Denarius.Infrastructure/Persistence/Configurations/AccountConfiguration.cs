using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Denarius.Infrastructure.Persistence.Configurations;

public class AccountConfiguration : IEntityTypeConfiguration<Account>
{
    public void Configure(EntityTypeBuilder<Account> builder)
    {
        builder.ToTable("Accounts");

        builder.HasKey(a => a.Id);

        // A complex property, and not a conversion, so that the search and the ordering by name run in the database.
        builder.ComplexProperty(a => a.Name, name => name.Property(n => n.Value)
            .HasColumnName("Name")
            .HasMaxLength(Name.MaxLength)
            .IsRequired());

        builder.Property(a => a.Color)
            .HasConversion(color => color.HexCode, hexCode => new Color(hexCode))
            .HasColumnName("Color")
            .HasMaxLength(7)
            .IsRequired();

        builder.Property(a => a.CreatedAt).IsRequired();
        builder.Property(a => a.UpdatedAt).IsRequired();
    }
}
