using Denarius.Domain.Shared;

namespace Denarius.Domain.Tests.Shared;

public class EntityTests
{
    private class SomeEntity(DateTime createdAt) : Entity(createdAt)
    {
        public void Change() => MarkAsUpdated();
    }

    [Fact]
    public void Constructor_CreatedAtWithMoreThanMicroseconds_KeepsItToTheMicrosecond()
    {
        var microsecond = new DateTime(2026, 12, 27, 16, 48, 29, 879, 961, DateTimeKind.Utc);

        var entity = new SomeEntity(microsecond.AddTicks(9));

        Assert.Equal(microsecond, entity.CreatedAt);
        Assert.Equal(microsecond, entity.UpdatedAt);
        Assert.Equal(DateTimeKind.Utc, entity.CreatedAt.Kind);
    }

    [Fact]
    public void MarkAsUpdated_KeepsTheTimeToTheMicrosecond()
    {
        var entity = new SomeEntity(DateTime.UtcNow);

        // One time in ten the clock has no such part, so a single change would prove little.
        var times = Enumerable.Range(0, 50).Select(_ =>
        {
            entity.Change();
            return entity.UpdatedAt;
        }).ToList();

        Assert.All(times, time => Assert.Equal(0, time.Ticks % TimeSpan.TicksPerMicrosecond));
        Assert.All(times, time => Assert.Equal(DateTimeKind.Utc, time.Kind));
    }
}
