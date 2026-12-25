using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Denarius.Infrastructure.Persistence.Configurations;

public class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> builder)
    {
        builder.ToTable("Categories");

        builder.HasKey(c => c.Id);

        // A complex property, and not a conversion, so that the search and the ordering by name run in the database.
        builder.ComplexProperty(c => c.Name, name => name.Property(n => n.Value)
            .HasColumnName("Name")
            .HasMaxLength(Name.MaxLength)
            .IsRequired());

        builder.Property(c => c.Color)
            .HasConversion(color => color.HexCode, hexCode => new Color(hexCode))
            .HasColumnName("Color")
            .HasMaxLength(7)
            .IsRequired();

        builder.Property(c => c.CreatedAt).IsRequired();
        builder.Property(c => c.UpdatedAt).IsRequired();
    }
}
