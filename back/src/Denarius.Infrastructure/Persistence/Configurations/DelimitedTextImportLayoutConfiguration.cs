using Denarius.Domain.Imports;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Denarius.Infrastructure.Persistence.Configurations;

/// <summary>What only a layout for delimited text files has.</summary>
public class DelimitedTextImportLayoutConfiguration : IEntityTypeConfiguration<DelimitedTextImportLayout>
{
    /// <summary>One code point, which can take two UTF-16 units.</summary>
    private const int SeparatorMaxLength = 2;

    public void Configure(EntityTypeBuilder<DelimitedTextImportLayout> builder)
    {
        builder.ToTable("DelimitedTextImportLayouts");

        builder.Property(l => l.Separator)
            .HasMaxLength(SeparatorMaxLength)
            .IsRequired();

        builder.Property(l => l.ColumnCount).IsRequired();
    }
}
