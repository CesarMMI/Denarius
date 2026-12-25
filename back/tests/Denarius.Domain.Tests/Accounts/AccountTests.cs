using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;

namespace Denarius.Domain.Tests.Accounts;

public class AccountTests
{
    private static Color ValidColor => new("#FF0000");

    [Fact]
    public void Constructor_ValidNameAndColor_CreatesAccount()
    {
        var account = new Account(new Name("Carteira"), ValidColor);

        Assert.NotEqual(Guid.Empty, account.Id);
        Assert.Equal("Carteira", account.Name.Value);
        Assert.Equal(ValidColor, account.Color);
        Assert.True((account.UpdatedAt - account.CreatedAt).Duration() < TimeSpan.FromSeconds(1));
    }

    [Fact]
    public void Update_ValidNameAndColor_UpdatesFieldsAndTimestamp()
    {
        var account = new Account(new Name("Carteira"), ValidColor);
        var newColor = new Color("#00FF00");

        account.Update(new Name("  Banco  "), newColor);

        Assert.Equal("Banco", account.Name.Value);
        Assert.Equal(newColor, account.Color);
        Assert.True(account.UpdatedAt >= account.CreatedAt);
    }
}
