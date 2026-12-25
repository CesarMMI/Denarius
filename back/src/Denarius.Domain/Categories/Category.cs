using Denarius.Domain.Shared;

namespace Denarius.Domain.Categories;

public class Category : Entity
{
    public const int NameMaxLength = 100;

    public string Name { get; private set; }
    public Color Color { get; private set; }

    public Category(string name, Color color) : base(DateTime.UtcNow)
    {
        Name = ValidateName(name);
        Color = color;
    }

    /// <summary>For the persistence to read a saved category.</summary>
    private Category()
    {
        Name = null!;
        Color = null!;
    }

    public void Update(string name, Color color)
    {
        Name = ValidateName(name);
        Color = color;
        MarkAsUpdated();
    }

    private static string ValidateName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new DomainException("O nome da categoria não pode ser vazio.");

        name = name.Trim();

        if (name.Length > NameMaxLength)
            throw new DomainException($"O nome da categoria não pode ter mais que {NameMaxLength} caracteres.");

        return name;
    }
}
