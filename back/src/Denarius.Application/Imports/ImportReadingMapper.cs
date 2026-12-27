using Denarius.Domain.Shared;
using DomainImports = Denarius.Domain.Imports;

namespace Denarius.Application.Imports;

/// <summary>
/// Maps the JSON definition of a reading to the domain and back. Shared by the layouts and the reading of a file,
/// so it needs neither a name nor defaults. The rules of the definition are the domain's, and they come out as <see cref="DomainException"/>.
/// </summary>
internal static class ImportReadingMapper
{
    public static DomainImports.ImportReading ToDomain(this ImportReadingInput? input)
    {
        if (input is null)
            throw new DomainException("A definição da leitura é obrigatória.");

        var fields = input.Fields?.Select(ToDomain);

        switch (input.Format)
        {
            case ImportFormat.DelimitedText:
                var options = input.DelimitedText
                    ?? throw new DomainException("As opções do texto delimitado são obrigatórias.");

                return new DomainImports.DelimitedTextReading(options.Separator, options.ColumnCount, input.SkippedLines, input.HasHeader, input.InvertSign, fields ?? []);
            default:
                throw new ArgumentOutOfRangeException(nameof(input), input.Format, "Unknown import format.");
        }
    }

    /// <summary>
    /// The definition of a saved layout as the API shows it, with the fields by position, as the database does not keep their order.
    /// It comes as saved, without going through the rules of a reading: a layout saved before a rule is still shown.
    /// </summary>
    public static ImportReadingInput ToInput(this DomainImports.ImportLayout layout)
    {
        var fields = layout.Fields.OrderBy(f => f.Position).Select(ToInput).ToList();

        return layout switch
        {
            DomainImports.DelimitedTextImportLayout delimitedText => new ImportReadingInput(
                ImportFormat.DelimitedText,
                new DelimitedTextOptionsInput(delimitedText.Separator, delimitedText.ColumnCount),
                layout.SkippedLines, layout.HasHeader, layout.InvertSign, fields),
            _ => throw new ArgumentOutOfRangeException(nameof(layout), layout.Format, "Unknown import format.")
        };
    }

    private static DomainImports.ImportLayoutField? ToDomain(ImportLayoutFieldInput? field)
        => field is null
            ? null
            : new DomainImports.ImportLayoutField(field.Position, ToDomain(field.Destination), field.DateFormat is { } date ? ToDomain(date) : null, field.ValueFormat is { } value ? ToDomain(value) : null);

    private static ImportLayoutFieldInput ToInput(DomainImports.ImportLayoutField field)
        => new(field.Position, ToInput(field.Destination), field.DateFormat is { } date ? ToInput(date) : null, field.ValueFormat is { } value ? ToInput(value) : null);

    private static DomainImports.ImportFieldDestination ToDomain(ImportFieldDestination destination) => destination switch
    {
        ImportFieldDestination.Date => DomainImports.ImportFieldDestination.Date,
        ImportFieldDestination.Description => DomainImports.ImportFieldDestination.Description,
        ImportFieldDestination.Value => DomainImports.ImportFieldDestination.Value,
        _ => throw new ArgumentOutOfRangeException(nameof(destination), destination, "Unknown field destination.")
    };

    private static ImportFieldDestination ToInput(DomainImports.ImportFieldDestination destination) => destination switch
    {
        DomainImports.ImportFieldDestination.Date => ImportFieldDestination.Date,
        DomainImports.ImportFieldDestination.Description => ImportFieldDestination.Description,
        DomainImports.ImportFieldDestination.Value => ImportFieldDestination.Value,
        _ => throw new ArgumentOutOfRangeException(nameof(destination), destination, "Unknown field destination.")
    };

    private static DomainImports.ImportDateFormat ToDomain(ImportDateFormat format) => format switch
    {
        ImportDateFormat.DayMonthYear => DomainImports.ImportDateFormat.DayMonthYear,
        ImportDateFormat.MonthDayYear => DomainImports.ImportDateFormat.MonthDayYear,
        ImportDateFormat.YearMonthDay => DomainImports.ImportDateFormat.YearMonthDay,
        _ => throw new ArgumentOutOfRangeException(nameof(format), format, "Unknown date format.")
    };

    private static ImportDateFormat ToInput(DomainImports.ImportDateFormat format) => format switch
    {
        DomainImports.ImportDateFormat.DayMonthYear => ImportDateFormat.DayMonthYear,
        DomainImports.ImportDateFormat.MonthDayYear => ImportDateFormat.MonthDayYear,
        DomainImports.ImportDateFormat.YearMonthDay => ImportDateFormat.YearMonthDay,
        _ => throw new ArgumentOutOfRangeException(nameof(format), format, "Unknown date format.")
    };

    private static DomainImports.ImportValueFormat ToDomain(ImportValueFormat format) => format switch
    {
        ImportValueFormat.CommaDecimal => DomainImports.ImportValueFormat.CommaDecimal,
        ImportValueFormat.DotDecimal => DomainImports.ImportValueFormat.DotDecimal,
        _ => throw new ArgumentOutOfRangeException(nameof(format), format, "Unknown value format.")
    };

    private static ImportValueFormat ToInput(DomainImports.ImportValueFormat format) => format switch
    {
        DomainImports.ImportValueFormat.CommaDecimal => ImportValueFormat.CommaDecimal,
        DomainImports.ImportValueFormat.DotDecimal => ImportValueFormat.DotDecimal,
        _ => throw new ArgumentOutOfRangeException(nameof(format), format, "Unknown value format.")
    };
}
