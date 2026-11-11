using Denarius.Domain.Entities;
using Denarius.Domain.Exceptions;
using Denarius.Domain.ValueObjects;

namespace Denarius.Domain.Tests.Entities;

public class AccountTests
{
    private static Color ValidColor => new("#FF0000");

    [Fact]
    public void Constructor_ValidNameAndColor_CreatesAccount()
    {
        var account = new Account("Carteira", ValidColor);

        Assert.NotEqual(Guid.Empty, account.Id);
        Assert.Equal("Carteira", account.Name);
        Assert.Equal(ValidColor, account.Color);
        Assert.True((account.UpdatedAt - account.CreatedAt).Duration() < TimeSpan.FromSeconds(1));
    }

    [Fact]
    public void Constructor_NameWithSurroundingWhitespace_TrimsName()
    {
        var account = new Account("  Carteira  ", ValidColor);

        Assert.Equal("Carteira", account.Name);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public void Constructor_EmptyOrWhitespaceName_ThrowsDomainException(string? name)
    {
        var exception = Assert.Throws<DomainException>(() => new Account(name!, ValidColor));

        Assert.Equal("O nome da conta não pode ser vazio.", exception.Message);
    }

    [Fact]
    public void Constructor_NameAtMaxLength_CreatesAccount()
    {
        var name = new string('a', Account.NameMaxLength);

        Assert.Equal(name, new Account(name, ValidColor).Name);
    }

    [Fact]
    public void Constructor_NameLongerThanMaxLength_ThrowsDomainException()
    {
        var name = new string('a', Account.NameMaxLength + 1);

        Assert.Throws<DomainException>(() => new Account(name, ValidColor));
    }

    [Fact]
    public void Update_ValidNameAndColor_UpdatesFieldsAndTimestamp()
    {
        var account = new Account("Carteira", ValidColor);
        var newColor = new Color("#00FF00");

        account.Update("  Banco  ", newColor);

        Assert.Equal("Banco", account.Name);
        Assert.Equal(newColor, account.Color);
        Assert.True(account.UpdatedAt >= account.CreatedAt);
    }

    [Fact]
    public void Update_EmptyName_ThrowsDomainExceptionAndKeepsOriginalState()
    {
        var account = new Account("Carteira", ValidColor);

        Assert.Throws<DomainException>(() => account.Update("", new Color("#00FF00")));
        Assert.Equal("Carteira", account.Name);
        Assert.Equal(ValidColor, account.Color);
    }
}
