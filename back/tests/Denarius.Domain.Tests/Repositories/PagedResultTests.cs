using Denarius.Domain.Repositories;

namespace Denarius.Domain.Tests.Repositories;

public class PagedResultTests
{
    [Fact]
    public void Constructor_KeepsTheItemsAndTheTotal()
    {
        var result = new PagedResult<int>([1, 2], 7);

        Assert.Equal([1, 2], result.Items);
        Assert.Equal(7, result.Total);
    }

    [Fact]
    public void Map_ConvertsTheItemsInOrderAndKeepsTheTotal()
    {
        var result = new PagedResult<int>([3, 1, 2], 30);

        var mapped = result.Map(i => $"#{i}");

        Assert.Equal(["#3", "#1", "#2"], mapped.Items);
        Assert.Equal(30, mapped.Total);
    }

    [Fact]
    public void Map_EmptyPage_KeepsTheTotal()
    {
        var mapped = new PagedResult<int>([], 12).Map(i => i.ToString());

        Assert.Empty(mapped.Items);
        Assert.Equal(12, mapped.Total);
    }
}
