using Denarius.Domain.Exceptions;

namespace Denarius.Domain.Imports;

/// <summary>
/// How to read a file, with no name and no defaults: what a reading receives and what a layout keeps. Each format is a subclass.
/// </summary>
public abstract class ImportReading
{
    public const int MaxSkippedLines = 100;

    public abstract ImportFormat Format { get; }
    public int SkippedLines { get; }
    public bool HasHeader { get; }
    public bool InvertSign { get; }
    public IReadOnlyList<ImportLayoutField> Fields { get; }

    protected ImportReading(int skippedLines, bool hasHeader, bool invertSign, IEnumerable<ImportLayoutField?> fields)
    {
        if (skippedLines < 0 || skippedLines > MaxSkippedLines)
            throw new DomainException($"As linhas a ignorar devem ser de 0 a {MaxSkippedLines}.");

        var validFields = ValidateFields(fields);

        SkippedLines = skippedLines;
        HasHeader = hasHeader;
        InvertSign = invertSign;
        Fields = validFields;
    }

    /// <summary>The rules of the fields as a whole: the first one broken, in the order of the checks, is the one reported.</summary>
    private static ImportLayoutField[] ValidateFields(IEnumerable<ImportLayoutField?>? fields)
    {
        var list = new List<ImportLayoutField>();

        foreach (var field in fields ?? [])
            list.Add(field ?? throw new DomainException("O campo do layout é obrigatório."));

        if (list.Select(field => field.Position).Distinct().Count() != list.Count)
            throw new DomainException("Dois campos não podem ter a mesma posição.");

        if (list.Count(field => field.Destination == ImportFieldDestination.Date) != 1)
            throw new DomainException("O layout deve ter exatamente um campo de data.");

        if (list.Count(field => field.Destination == ImportFieldDestination.Value) != 1)
            throw new DomainException("O layout deve ter exatamente um campo de valor.");

        if (list.Count(field => field.Destination == ImportFieldDestination.Description) > 1)
            throw new DomainException("O layout pode ter no máximo um campo de descrição.");

        return list.ToArray();
    }
}
