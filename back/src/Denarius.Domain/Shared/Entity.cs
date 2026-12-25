namespace Denarius.Domain.Shared;

public abstract class Entity
{
    public Guid Id { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; private set; }

    /// <summary>A new entity, with an id of its own.</summary>
    protected Entity(DateTime createdAt)
    {
        Id = Guid.NewGuid();
        CreatedAt = createdAt;
        UpdatedAt = createdAt;
    }

    /// <summary>For the persistence, which fills in the saved values of an entity without applying its rules again.</summary>
    protected Entity()
    {
    }

    protected void MarkAsUpdated()
    {
        UpdatedAt = DateTime.UtcNow;
    }
}
