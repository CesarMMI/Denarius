using Denarius.Domain.Shared;

namespace Denarius.Domain.Tests.Shared;

public class NameTests
{
    [Theory]
    [InlineData("Carteira", "Carteira")]
    [InlineData("  Carteira  ", "Carteira")]
    [InlineData("Conta de casa", "Conta de casa")]
    public void Constructor_ValidName_KeepsItWithoutTheSurroundingWhitespace(string value, string expected)
    {
        Assert.Equal(expected, new Name(value).Value);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public void Constructor_EmptyOrWhitespaceName_ThrowsDomainException(string? value)
    {
        var exception = Assert.Throws<DomainException>(() => new Name(value!));

        Assert.Equal("O nome não pode ser vazio.", exception.Message);
    }

    [Fact]
    public void Constructor_NameLongerThanMaxLength_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => new Name(new string('a', 101)));

        Assert.Equal("O nome não pode ter mais que 100 caracteres.", exception.Message);
    }

    [Theory]
    [InlineData("a\0b")]
    [InlineData("a\0")]
    [InlineData("\0")]
    public void Constructor_NameWithTheNullCharacter_ThrowsDomainException(string value)
    {
        var exception = Assert.Throws<DomainException>(() => new Name(value));

        Assert.Equal("O nome tem um caractere inválido.", exception.Message);
    }

    [Fact]
    public void Constructor_LongNameWithTheNullCharacter_GivesTheLengthAsTheReason()
    {
        var exception = Assert.Throws<DomainException>(() => new Name(new string('a', 100) + "\0"));

        Assert.Equal("O nome não pode ter mais que 100 caracteres.", exception.Message);
    }

    [Fact]
    public void Constructor_NameWithAnotherControlCharacter_KeepsIt()
    {
        Assert.Equal("a\u0007b", new Name("a\u0007b").Value);
    }

    [Fact]
    public void Constructor_NameAtMaxLength_KeepsTheName()
    {
        var value = new string('a', 100);

        Assert.Equal(100, Name.MaxLength);
        Assert.Equal(value, new Name(value).Value);
    }

    [Fact]
    public void Constructor_NameLongerThanMaxLengthOnlyWithWhitespace_KeepsTheName()
    {
        Assert.Equal(100, new Name(" " + new string('a', 100) + " ").Value.Length);
    }

    [Fact]
    public void Equality_ComparesTheTrimmedText()
    {
        var a = new Name("Carteira");
        var b = new Name(" Carteira ");

        Assert.Equal(a, b);
        Assert.True(a == b);
        Assert.Equal(a.GetHashCode(), b.GetHashCode());
        Assert.True(a != new Name("carteira"));
    }
}
