using Denarius.Domain.Repositories;
using Denarius.Infrastructure.Persistence;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Listing;

public class QueryableOrderingExtensionsTests(ListingDbFixture fixture) : IClassFixture<ListingDbFixture>
{
    private static ListingItem Item(string group, int value = 0, string name = "") => new() { Group = group, Value = value, Name = name };

    private static IQueryable<ListingItem> Group(ListingDbContext context, string group) =>
        context.Items.AsNoTracking().Where(i => i.Group == group);

    [Theory]
    [InlineData(true, new[] { 1, 2, 3 })]
    [InlineData(false, new[] { 3, 2, 1 })]
    public async Task OrderBy_FollowsTheDirection(bool ascending, int[] expected)
    {
        var group = Guid.NewGuid().ToString();
        await fixture.SeedAsync([Item(group, 2), Item(group, 3), Item(group, 1)]);
        await using var context = fixture.CreateContext();

        var items = await Group(context, group).OrderBy(i => i.Value, ascending).ToListAsync();

        Assert.Equal(expected, items.Select(i => i.Value));
    }

    [Theory]
    [InlineData(true, new[] { "a1", "a2", "b1", "b2" })]
    [InlineData(false, new[] { "a2", "a1", "b2", "b1" })]
    public async Task ThenBy_FollowsTheDirectionWithinTheTies(bool ascending, string[] expected)
    {
        var group = Guid.NewGuid().ToString();
        await fixture.SeedAsync([Item(group, 1, "b1"), Item(group, 2, "a2"), Item(group, 1, "a1"), Item(group, 2, "b2")]);
        await using var context = fixture.CreateContext();

        var items = await Group(context, group).OrderBy(i => i.Name.Substring(0, 1), true).ThenBy(i => i.Value, ascending).ToListAsync();

        Assert.Equal(expected, items.Select(i => i.Name));
    }

    [Fact]
    public async Task ThenById_FullTie_OrdersByTheIdAscending()
    {
        var group = Guid.NewGuid().ToString();
        await fixture.SeedAsync(Enumerable.Range(0, 8).Select(_ => Item(group, 5)));
        await using var context = fixture.CreateContext();

        var ordered = await Group(context, group).OrderBy(i => i.Value, false).ThenById(i => i.Id).Select(i => i.Id).ToListAsync();
        var byId = await Group(context, group).OrderBy(i => i.Id).Select(i => i.Id).ToListAsync();

        Assert.Equal(byId, ordered);
    }

    [Fact]
    public async Task ThenById_FullTie_EveryPageTogetherIsTheWholeListWithoutRepeats()
    {
        var group = Guid.NewGuid().ToString();
        await fixture.SeedAsync(Enumerable.Range(0, 9).Select(_ => Item(group, 5)));
        await using var context = fixture.CreateContext();
        IQueryable<ListingItem> Query() => Group(context, group).OrderBy(i => i.Value, true).ThenById(i => i.Id);

        var whole = await Query().Select(i => i.Id).ToListAsync();
        var paged = new List<Guid>();
        for (var number = 1; number <= 5; number++)
            paged.AddRange((await Query().ToPagedResultAsync(new Page(number, 2))).Items.Select(i => i.Id));

        Assert.Equal(whole, paged);
        Assert.Equal(9, paged.Distinct().Count());
    }

    [Fact]
    public async Task ThenById_InAProjection_BreaksTheTie()
    {
        var group = Guid.NewGuid().ToString();
        await fixture.SeedAsync(Enumerable.Range(0, 5).Select(_ => Item(group, 5)));
        await using var context = fixture.CreateContext();

        var ordered = await Group(context, group)
            .Select(i => new { Row = i, Double = i.Value * 2 })
            .OrderBy(x => x.Double, true)
            .ThenById(x => x.Row.Id)
            .Select(x => x.Row.Id)
            .ToListAsync();
        var byId = await Group(context, group).OrderBy(i => i.Id).Select(i => i.Id).ToListAsync();

        Assert.Equal(byId, ordered);
    }

    [Fact]
    public async Task OrderBy_PortugueseCollation_IsTheBrazilianAlphabeticalOrder()
    {
        var group = Guid.NewGuid().ToString();
        await fixture.SeedAsync(new[] { "Banana", "Água", "agua", "água", "Agua" }.Select(n => Item(group, name: n)));
        await using var context = fixture.CreateContext();

        var ascending = await Group(context, group)
            .OrderBy(i => EF.Functions.Collate(i.Name, DenariusDbContext.PortugueseCollation), true)
            .Select(i => i.Name)
            .ToListAsync();
        var descending = await Group(context, group)
            .OrderBy(i => EF.Functions.Collate(i.Name, DenariusDbContext.PortugueseCollation), false)
            .Select(i => i.Name)
            .ToListAsync();

        Assert.Equal(["agua", "Agua", "água", "Água", "Banana"], ascending);
        Assert.Equal(["Banana", "Água", "água", "Agua", "agua"], descending);
    }
}
