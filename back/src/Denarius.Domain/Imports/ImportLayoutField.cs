using Denarius.Domain.Exceptions;

namespace Denarius.Domain.Imports;

/// <summary>What one column of the file fills in the transaction, and how to read it.</summary>
public sealed record ImportLayoutField
{
    public const int MaxPosition = 100;

    /// <summary>The column number, starting at 1.</summary>
    public int Position { get; }
    public ImportFieldDestination Destination { get; }
    public ImportDateFormat? DateFormat { get; }
    public ImportValueFormat? ValueFormat { get; }

    public ImportLayoutField(int position, ImportFieldDestination destination, ImportDateFormat? dateFormat = null, ImportValueFormat? valueFormat = null)
    {
        if (position < 1 || position > MaxPosition)
            throw new DomainException($"A posição de um campo deve ser de 1 a {MaxPosition}.");

        if (destination == ImportFieldDestination.Date && dateFormat is null)
            throw new DomainException("O campo de data precisa do formato da data.");

        if (destination == ImportFieldDestination.Value && valueFormat is null)
            throw new DomainException("O campo de valor precisa do formato do valor.");

        if (destination != ImportFieldDestination.Date && dateFormat is not null)
            throw new DomainException("Só o campo de data tem formato da data.");

        if (destination != ImportFieldDestination.Value && valueFormat is not null)
            throw new DomainException("Só o campo de valor tem formato do valor.");

        Position = position;
        Destination = destination;
        DateFormat = dateFormat;
        ValueFormat = valueFormat;
    }
}
