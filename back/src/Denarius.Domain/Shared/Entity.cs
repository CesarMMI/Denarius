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
        CreatedAt = ToMicrosecond(createdAt);
        UpdatedAt = CreatedAt;
    }

    /// <summary>For the persistence, which fills in the saved values of an entity without applying its rules again.</summary>
    protected Entity()
    {
    }

    protected void MarkAsUpdated()
    {
        UpdatedAt = ToMicrosecond(DateTime.UtcNow);
    }

    /// <summary>The clock is ten times finer than what is kept of a time. Without the cut, the entity would change when read back.</summary>
    private static DateTime ToMicrosecond(DateTime time) => time.AddTicks(-(time.Ticks % TimeSpan.TicksPerMicrosecond));
}
