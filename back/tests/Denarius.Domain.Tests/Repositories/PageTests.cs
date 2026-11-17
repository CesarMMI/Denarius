using Denarius.Domain.Repositories;

namespace Denarius.Domain.Tests.Repositories;

public class PageTests
{
    [Fact]
    public void Constants_AreTheDefaultAndTheLargestSize()
    {
        Assert.Equal(10, Page.DefaultSize);
        Assert.Equal(100, Page.MaxSize);
    }

    [Fact]
    public void Constructor_KeepsTheNumberAndTheSize()
    {
        var page = new Page(3, 25);

        Assert.Equal(3, page.Number);
        Assert.Equal(25, page.Size);
    }

    [Theory]
    [InlineData(1, 10, 0)]
    [InlineData(2, 10, 10)]
    [InlineData(3, 25, 50)]
    [InlineData(1, 100, 0)]
    public void Offset_IsTheItemsOfThePreviousPages(int number, int size, long offset)
    {
        Assert.Equal(offset, new Page(number, size).Offset);
    }

    [Fact]
    public void Offset_LargestNumberAndSize_DoesNotOverflow()
    {
        var page = new Page(int.MaxValue, Page.MaxSize);

        Assert.Equal((int.MaxValue - 1L) * 100, page.Offset);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(int.MinValue)]
    public void Constructor_NumberBelowOne_Throws(int number)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => new Page(number, 10));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(101)]
    public void Constructor_SizeOutOfOneToMax_Throws(int size)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => new Page(1, size));
    }
}
