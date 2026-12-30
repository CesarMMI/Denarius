using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Repositories;

public class CategoryRepositoryTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    public async Task InitializeAsync()
    {
        await using var context = fixture.CreateContext();
        await context.Database.ExecuteSqlRawAsync("""TRUNCATE TABLE "Transactions", "Categories", "Accounts" CASCADE""");
    }

    public Task DisposeAsync() => Task.CompletedTask;

    private static DateTime Utc(int year, int month, int day, int hour = 0, int minute = 0, int second = 0, int millisecond = 0) =>
        new(year, month, day, hour, minute, second, millisecond, DateTimeKind.Utc);

    private int _created;

    /// <summary>Adds a category created after the ones before it.</summary>
    private async Task<Category> AddCategoryAsync(string name, string color = "#FF0000")
    {
        await using var context = fixture.CreateContext();
        var category = new Category(new Name(name), new Color(color)) { CreatedAt = Utc(2026, 1, 1).AddMinutes(_created++) };
        context.Categories.Add(category);
        await context.SaveChangesAsync();

        return category;
    }

    [Fact]
    public async Task GetExistingIdsAsync_ReturnsOnlyTheIdsThatExistWithoutTrackingThem()
    {
        var mercado = await AddCategoryAsync("Mercado");
        var lazer = await AddCategoryAsync("Lazer");
        await using var context = fixture.CreateContext();

        var ids = await new CategoryRepository(context).GetExistingIdsAsync([mercado.Id, Guid.NewGuid(), lazer.Id, mercado.Id]);

        Assert.Equal(new HashSet<Guid> { mercado.Id, lazer.Id }, ids);
        Assert.Empty(context.ChangeTracker.Entries());
    }

    [Fact]
    public async Task GetByIdAsync_RowThatBreaksARuleOfTheEntity_ReturnsItAsSaved()
    {
        var added = await AddCategoryAsync("Lazer");
        var updatedAt = Utc(2026, 2, 3);
        await using (var setup = fixture.CreateContext())
            await setup.Database.ExecuteSqlAsync($"""UPDATE "Categories" SET "Name" = '  ', "UpdatedAt" = {updatedAt} WHERE "Id" = {added.Id}""");

        await using var context = fixture.CreateContext();
        var saved = await new CategoryRepository(context).GetByIdAsync(added.Id);

        Assert.NotNull(saved);
        Assert.Equal(added.Id, saved.Id);
        Assert.Equal("  ", saved.Name.Value);
        Assert.Equal(new Color("#FF0000"), saved.Color);
        Assert.Equal(added.CreatedAt, saved.CreatedAt);
        Assert.Equal(updatedAt, saved.UpdatedAt);
    }

    [Fact]
    public async Task ExistsAsync_TellsWhetherTheIdExists()
    {
        var mercado = await AddCategoryAsync("Mercado");
        await using var context = fixture.CreateContext();
        var repository = new CategoryRepository(context);

        Assert.True(await repository.ExistsAsync(mercado.Id));
        Assert.False(await repository.ExistsAsync(Guid.NewGuid()));
    }
}
