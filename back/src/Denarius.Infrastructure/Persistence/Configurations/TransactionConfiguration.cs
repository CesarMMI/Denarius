using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Denarius.Infrastructure.Persistence.Configurations;

public class TransactionConfiguration : IEntityTypeConfiguration<Transaction>
{
    public void Configure(EntityTypeBuilder<Transaction> builder)
    {
        builder.ToTable("Transactions");

        builder.HasKey(t => t.Id);

        // A complex property, and not a conversion, so that the search and the ordering by the text run in the database.
        builder.ComplexProperty(t => t.Description, description => description.Property(d => d.Value)
            .HasColumnName("Description")
            .HasMaxLength(Description.MaxLength)
            .IsRequired());

        builder.Property(t => t.Date)
            .IsRequired();

        builder.HasIndex(t => t.Date);

        // A complex property, and not a conversion, so that the filters and the sums on the amount run in the database.
        builder.ComplexProperty(t => t.Value, value => value.Property(v => v.Amount)
            .HasColumnName("Value")
            .HasPrecision(18, 2)
            .IsRequired());

        builder.Property(t => t.CategoryId)
            .IsRequired();

        builder.HasOne<Category>()
            .WithMany()
            .HasForeignKey(t => t.CategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Property(t => t.AccountId)
            .IsRequired();

        // The foreign key gets an index, which the account filter and the account balances use.
        builder.HasOne<Account>()
            .WithMany()
            .HasForeignKey(t => t.AccountId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Property(t => t.CreatedAt).IsRequired();
        builder.Property(t => t.UpdatedAt).IsRequired();
    }
}
