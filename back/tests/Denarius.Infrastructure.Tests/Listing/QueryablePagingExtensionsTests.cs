using Denarius.Domain.Repositories;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Listing;

public class QueryablePagingExtensionsTests(ListingDbFixture fixture) : IClassFixture<ListingDbFixture>
{
    /// <summary>Sixty rows valued 1 to 60, under a new group.</summary>
    private async Task<string> SeedSixtyAsync()
    {
        var group = Guid.NewGuid().ToString();
        await fixture.SeedAsync(Enumerable.Range(1, 60).Select(v => new ListingItem { Group = group, Value = v }));
        return group;
    }

    private static IQueryable<ListingItem> Ordered(ListingDbContext context, string group) =>
        context.Items.AsNoTracking().Where(i => i.Group == group).OrderBy(i => i.Value);

    [Fact]
    public async Task ToPagedResultAsync_MiddlePage_ReturnsItsItemsAndTheTotal()
    {
        var group = await SeedSixtyAsync();
        await using var context = fixture.CreateContext();

        var result = await Ordered(context, group).ToPagedResultAsync(new Page(2, 25));

        Assert.Equal(Enumerable.Range(26, 25), result.Items.Select(i => i.Value));
        Assert.Equal(60, result.Total);
    }

    [Fact]
    public async Task ToPagedResultAsync_LastPartialPage_ReturnsTheRemainingItems()
    {
        var group = await SeedSixtyAsync();
        await using var context = fixture.CreateContext();

        var result = await Ordered(context, group).ToPagedResultAsync(new Page(3, 25));

        Assert.Equal(Enumerable.Range(51, 10), result.Items.Select(i => i.Value));
        Assert.Equal(60, result.Total);
    }

    [Theory]
    [InlineData(4, 25)]
    [InlineData(int.MaxValue, 100)]
    public async Task ToPagedResultAsync_PageAfterTheLast_IsEmptyWithTheTotal(int number, int size)
    {
        var group = await SeedSixtyAsync();
        await using var context = fixture.CreateContext();

        var result = await Ordered(context, group).ToPagedResultAsync(new Page(number, size));

        Assert.Empty(result.Items);
        Assert.Equal(60, result.Total);
    }

    [Fact]
    public async Task ToPagedResultAsync_PageAfterTheLast_OnlyCounts()
    {
        var group = await SeedSixtyAsync();
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);

        await Ordered(context, group).ToPagedResultAsync(new Page(int.MaxValue, 100));

        var command = Assert.Single(commands);
        Assert.Contains("COUNT(", command, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ToPagedResultAsync_Page_ReadsOnlyThePageFromTheDatabase()
    {
        var group = await SeedSixtyAsync();
        var commands = new List<string>();
        await using var context = fixture.CreateContext(commands.Add);

        await Ordered(context, group).ToPagedResultAsync(new Page(2, 10));

        Assert.Equal(2, commands.Count);
        Assert.Contains("COUNT(", commands[0], StringComparison.OrdinalIgnoreCase);
        Assert.Contains("LIMIT", commands[1], StringComparison.OrdinalIgnoreCase);
        Assert.Contains("OFFSET", commands[1], StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ToPagedResultAsync_WithFilter_TotalCountsOnlyTheMatchingItems()
    {
        var group = await SeedSixtyAsync();
        await using var context = fixture.CreateContext();

        var result = await Ordered(context, group).Where(i => i.Value % 2 == 0).ToPagedResultAsync(new Page(1, 10));

        Assert.Equal([2, 4, 6, 8, 10, 12, 14, 16, 18, 20], result.Items.Select(i => i.Value));
        Assert.Equal(30, result.Total);
    }

    [Fact]
    public async Task ToPagedResultAsync_EveryPage_TogetherAreTheWholeListWithTheSameTotal()
    {
        var group = await SeedSixtyAsync();
        await using var context = fixture.CreateContext();

        var values = new List<int>();
        var totals = new HashSet<int>();
        for (var number = 1; number <= 9; number++)
        {
            var result = await Ordered(context, group).ToPagedResultAsync(new Page(number, 7));
            values.AddRange(result.Items.Select(i => i.Value));
            totals.Add(result.Total);
        }

        Assert.Equal(Enumerable.Range(1, 60), values);
        Assert.Equal([60], totals);
    }

    [Fact]
    public async Task ToPagedResultAsync_NoItems_IsEmptyWithZeroTotal()
    {
        await using var context = fixture.CreateContext();

        var result = await Ordered(context, Guid.NewGuid().ToString()).ToPagedResultAsync(new Page(1, 10));

        Assert.Empty(result.Items);
        Assert.Equal(0, result.Total);
    }
}
