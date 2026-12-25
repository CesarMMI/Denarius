using Denarius.Domain.Shared;

namespace Denarius.Domain.Categories;

public class Category : Entity
{
    public Name Name { get; private set; }
    public Color Color { get; private set; }

    public Category(Name name, Color color) : base(DateTime.UtcNow)
    {
        Name = name;
        Color = color;
    }

    /// <summary>For the persistence to read a saved category.</summary>
    private Category()
    {
        Name = null!;
        Color = null!;
    }

    public void Update(Name name, Color color)
    {
        Name = name;
        Color = color;
        MarkAsUpdated();
    }
}
