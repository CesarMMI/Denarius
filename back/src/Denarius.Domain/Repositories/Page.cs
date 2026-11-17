namespace Denarius.Domain.Repositories;

/// <summary>Which page of a list a repository returns. The API validates the request; an invalid page here is a bug.</summary>
public record Page
{
    public const int DefaultSize = 10;
    public const int MaxSize = 100;

    /// <summary>Starts at 1.</summary>
    public int Number { get; }

    /// <summary>From 1 to <see cref="MaxSize"/>.</summary>
    public int Size { get; }

    /// <summary>How many items come before this page. A <c>long</c>, so the largest page number does not overflow.</summary>
    public long Offset => (Number - 1L) * Size;

    public Page(int number, int size)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(number, 1);
        ArgumentOutOfRangeException.ThrowIfLessThan(size, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(size, MaxSize);

        Number = number;
        Size = size;
    }
}
