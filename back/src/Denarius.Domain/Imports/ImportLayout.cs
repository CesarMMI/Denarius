using Denarius.Domain.Entities;
using Denarius.Domain.Exceptions;

namespace Denarius.Domain.Imports;

/// <summary>A saved way to read a kind of file: a name, optional defaults for the transactions and a reading. Each format is a subclass.</summary>
public abstract class ImportLayout : Entity
{
    public const int NameMaxLength = 100;

    private readonly List<ImportLayoutField> _fields = [];

    public string Name { get; private set; }
    public Guid? DefaultCategoryId { get; private set; }
    public Guid? DefaultAccountId { get; private set; }
    public abstract ImportFormat Format { get; }
    public int SkippedLines { get; private set; }
    public bool HasHeader { get; private set; }
    public bool InvertSign { get; private set; }
    public IReadOnlyList<ImportLayoutField> Fields => _fields;

    protected ImportLayout(string name, Guid? defaultCategoryId, Guid? defaultAccountId, ImportReading reading) : base(Guid.NewGuid(), DateTime.UtcNow, DateTime.UtcNow)
    {
        Name = ValidateName(name);
        DefaultCategoryId = defaultCategoryId;
        DefaultAccountId = defaultAccountId;
        SkippedLines = reading.SkippedLines;
        HasHeader = reading.HasHeader;
        InvertSign = reading.InvertSign;
        _fields.AddRange(reading.Fields);
    }

    /// <summary>For the persistence to materialize a saved layout.</summary>
    protected ImportLayout(Guid id, DateTime createdAt, DateTime updatedAt, string name, Guid? defaultCategoryId, Guid? defaultAccountId, int skippedLines, bool hasHeader, bool invertSign)
        : base(id, createdAt, updatedAt)
    {
        Name = name;
        DefaultCategoryId = defaultCategoryId;
        DefaultAccountId = defaultAccountId;
        SkippedLines = skippedLines;
        HasHeader = hasHeader;
        InvertSign = invertSign;
    }

    /// <summary>The reading this layout keeps.</summary>
    public abstract ImportReading ToReading();

    /// <summary>Whether <paramref name="reading"/> is of this layout's format. The format is fixed at creation.</summary>
    protected abstract bool Accepts(ImportReading reading);

    /// <summary>Keeps the format-specific part of <paramref name="reading"/>, already checked by <see cref="Accepts"/>.</summary>
    protected abstract void ApplyFormatOptions(ImportReading reading);

    /// <summary>Replaces the name, the defaults and the whole reading. The format cannot change.</summary>
    public void Update(string name, Guid? defaultCategoryId, Guid? defaultAccountId, ImportReading reading)
    {
        if (!Accepts(reading))
            throw new DomainException("O formato de um layout não pode ser alterado.");

        var validName = ValidateName(name);

        Name = validName;
        DefaultCategoryId = defaultCategoryId;
        DefaultAccountId = defaultAccountId;
        SkippedLines = reading.SkippedLines;
        HasHeader = reading.HasHeader;
        InvertSign = reading.InvertSign;
        _fields.Clear();
        _fields.AddRange(reading.Fields);
        ApplyFormatOptions(reading);
        MarkAsUpdated();
    }

    private static string ValidateName(string? name)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new DomainException("O nome do layout não pode ser vazio.");

        name = name.Trim();

        if (name.Length > NameMaxLength)
            throw new DomainException($"O nome do layout não pode ter mais que {NameMaxLength} caracteres.");

        return name;
    }
}
