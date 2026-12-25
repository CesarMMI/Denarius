using Denarius.Domain.Imports;
using Denarius.Domain.Shared;

namespace Denarius.Domain.Tests.Imports;

public class ImportLayoutTests
{
    private static DelimitedTextReading Reading(string separator = ";", int columnCount = 3, int skippedLines = 0, bool hasHeader = false, bool invertSign = false, IEnumerable<ImportLayoutField?>? fields = null)
        => new(separator, columnCount, skippedLines, hasHeader, invertSign, fields ?? DelimitedTextReadingTests.ValidFields());

    private static DelimitedTextImportLayout Layout(string name = "Extrato TXT", Guid? categoryId = null, Guid? accountId = null, DelimitedTextReading? reading = null)
        => new(new Name(name), categoryId, accountId, reading ?? Reading());

    [Fact]
    public void Constructor_ValidData_CreatesLayout()
    {
        var categoryId = Guid.NewGuid();
        var accountId = Guid.NewGuid();
        var reading = Reading(skippedLines: 2, hasHeader: true, invertSign: true);

        var layout = Layout("Extrato TXT", categoryId, accountId, reading);

        Assert.NotEqual(Guid.Empty, layout.Id);
        Assert.Equal("Extrato TXT", layout.Name.Value);
        Assert.Equal(categoryId, layout.DefaultCategoryId);
        Assert.Equal(accountId, layout.DefaultAccountId);
        Assert.Equal(ImportFormat.DelimitedText, layout.Format);
        Assert.Equal(";", layout.Separator);
        Assert.Equal(3, layout.ColumnCount);
        Assert.Equal(2, layout.SkippedLines);
        Assert.True(layout.HasHeader);
        Assert.True(layout.InvertSign);
        Assert.Equal(reading.Fields, layout.Fields);
        Assert.True((layout.UpdatedAt - layout.CreatedAt).Duration() < TimeSpan.FromSeconds(1));
    }

    [Fact]
    public void Constructor_WithoutDefaults_LeavesThemNull()
    {
        var layout = Layout();

        Assert.Null(layout.DefaultCategoryId);
        Assert.Null(layout.DefaultAccountId);
    }

    [Fact]
    public void Constructor_SameNameAsAnother_IsAllowed()
    {
        Assert.Equal(Layout("Banco").Name, Layout("Banco").Name);
    }

    [Fact]
    public void Constructor_KeepsTheDefinitionOfTheReading()
    {
        var definition = Reading("\t", 4, 1, true, true, [DelimitedTextReadingTests.DateField(1), DelimitedTextReadingTests.DescriptionField(2), DelimitedTextReadingTests.ValueField(4)]);

        var layout = Layout(reading: definition);

        Assert.Equal("\t", layout.Separator);
        Assert.Equal(4, layout.ColumnCount);
        Assert.Equal(1, layout.SkippedLines);
        Assert.True(layout.HasHeader);
        Assert.True(layout.InvertSign);
        Assert.Equal(definition.Fields, layout.Fields);
    }

    [Fact]
    public void Update_ValidData_ReplacesEverything()
    {
        var layout = Layout("Extrato TXT", Guid.NewGuid(), Guid.NewGuid());
        var newFields = new[] { DelimitedTextReadingTests.ValueField(1), DelimitedTextReadingTests.DateField(2), DelimitedTextReadingTests.DescriptionField(3) };
        var updatedBefore = layout.UpdatedAt;

        layout.Update(new Name("  Banco  "), null, null, Reading("\t", 3, 5, true, true, newFields));

        Assert.Equal("Banco", layout.Name.Value);
        Assert.Null(layout.DefaultCategoryId);
        Assert.Null(layout.DefaultAccountId);
        Assert.Equal("\t", layout.Separator);
        Assert.Equal(3, layout.ColumnCount);
        Assert.Equal(5, layout.SkippedLines);
        Assert.True(layout.HasHeader);
        Assert.True(layout.InvertSign);
        Assert.Equal(newFields, layout.Fields);
        Assert.True(layout.UpdatedAt >= updatedBefore);
    }

    [Fact]
    public void Update_NewDefaults_ReplacesThem()
    {
        var layout = Layout();
        var categoryId = Guid.NewGuid();
        var accountId = Guid.NewGuid();

        layout.Update(new Name("Banco"), categoryId, accountId, Reading());

        Assert.Equal(categoryId, layout.DefaultCategoryId);
        Assert.Equal(accountId, layout.DefaultAccountId);
    }

    [Fact]
    public void Update_ReadingOfAnotherFormat_ThrowsDomainExceptionAndKeepsOriginalState()
    {
        var layout = Layout("Extrato TXT");
        var originalFields = layout.Fields.ToList();

        var exception = Assert.Throws<DomainException>(() => layout.Update(new Name("Outro"), Guid.NewGuid(), null, new OtherFormatReading()));

        Assert.Equal("O formato de um layout não pode ser alterado.", exception.Message);
        Assert.Equal("Extrato TXT", layout.Name.Value);
        Assert.Null(layout.DefaultCategoryId);
        Assert.Equal(originalFields, layout.Fields);
    }

    /// <summary>A format that does not exist yet, to prove the rule that a layout keeps its format.</summary>
    private sealed class OtherFormatReading : ImportReading
    {
        public override ImportFormat Format => (ImportFormat)99;

        public OtherFormatReading() : base(0, false, false, DelimitedTextReadingTests.ValidFields())
        {
        }
    }
}
