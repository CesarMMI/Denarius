using Denarius.Domain.Categories;
using Denarius.Domain.Shared;

namespace Denarius.Domain.Tests.Categories;

public class CategoryTests
{
    private static Color ValidColor => new("#FF0000");

    [Fact]
    public void Constructor_ValidNameAndColor_CreatesCategory()
    {
        var category = new Category(new Name("Lazer"), ValidColor);

        Assert.NotEqual(Guid.Empty, category.Id);
        Assert.Equal("Lazer", category.Name.Value);
        Assert.Equal(ValidColor, category.Color);
        Assert.True((category.UpdatedAt - category.CreatedAt).Duration() < TimeSpan.FromSeconds(1));
    }

    [Fact]
    public void Update_ValidNameAndColor_UpdatesFieldsAndTimestamp()
    {
        var category = new Category(new Name("Lazer"), ValidColor);
        var newColor = new Color("#00FF00");

        category.Update(new Name("Transporte"), newColor);

        Assert.Equal("Transporte", category.Name.Value);
        Assert.Equal(newColor, category.Color);
        Assert.True(category.UpdatedAt >= category.CreatedAt);
    }
}
