using Denarius.Application.Imports;
using Denarius.Application.Imports.Layouts.Create;
using Denarius.Application.Imports.Layouts.Update;
using Denarius.Domain.Shared;
using DomainImports = Denarius.Domain.Imports;

namespace Denarius.Application.Tests.Imports.Layouts;

internal static class ImportLayoutTestData
{
    public static ImportLayoutFieldInput[] Fields() =>
    [
        new(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear),
        new(2, ImportFieldDestination.Description),
        new(3, ImportFieldDestination.Value, ValueFormat: ImportValueFormat.CommaDecimal)
    ];

    public static ImportReadingInput Reading(
        string separator = ";",
        int columnCount = 3,
        int skippedLines = 0,
        bool hasHeader = false,
        bool invertSign = false,
        IReadOnlyList<ImportLayoutFieldInput?>? fields = null)
        => new(ImportFormat.DelimitedText, new DelimitedTextOptionsInput(separator, columnCount), skippedLines, hasHeader, invertSign, fields ?? Fields());

    public static CreateImportLayoutInput CreateInput(string name = "Extrato TXT", Guid? categoryId = null, Guid? accountId = null, ImportReadingInput? reading = null)
        => new(name, categoryId, accountId, reading ?? Reading());

    public static UpdateImportLayoutInput UpdateInput(Guid id, string name = "Extrato TXT", Guid? categoryId = null, Guid? accountId = null, ImportReadingInput? reading = null)
        => new(name, categoryId, accountId, reading ?? Reading()) { Id = id };

    public static DomainImports.DelimitedTextImportLayout Layout(string name = "Extrato TXT", Guid? categoryId = null, Guid? accountId = null)
        => new(new Name(name), categoryId, accountId, new DomainImports.DelimitedTextReading(
            ";", 3, 1, true, false,
            [
                new DomainImports.ImportLayoutField(3, DomainImports.ImportFieldDestination.Value, valueFormat: DomainImports.ImportValueFormat.DotDecimal),
                new DomainImports.ImportLayoutField(1, DomainImports.ImportFieldDestination.Date, DomainImports.ImportDateFormat.YearMonthDay),
                new DomainImports.ImportLayoutField(2, DomainImports.ImportFieldDestination.Description)
            ]));

    /// <summary>The readings are records with a list, so they are compared part by part.</summary>
    public static void AssertSameReading(ImportReadingInput expected, ImportReadingInput actual)
    {
        Assert.Equal(expected.Format, actual.Format);
        Assert.Equal(expected.DelimitedText, actual.DelimitedText);
        Assert.Equal(expected.SkippedLines, actual.SkippedLines);
        Assert.Equal(expected.HasHeader, actual.HasHeader);
        Assert.Equal(expected.InvertSign, actual.InvertSign);
        Assert.Equal(expected.Fields, actual.Fields);
    }
}
