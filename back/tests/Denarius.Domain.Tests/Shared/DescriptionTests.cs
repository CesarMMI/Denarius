using Denarius.Domain.Shared;

namespace Denarius.Domain.Tests.Shared;

public class DescriptionTests
{
    private const string RequiredMessage = "A descrição da transação é obrigatória.";
    private const string TooLongMessage = "A descrição da transação não pode ter mais que 255 caracteres.";
    private const string InvalidCharacterMessage = "A descrição da transação tem um caractere inválido.";

    /// <summary>Every character .NET counts as white space: the Unicode spaces, the tab and the line breaks among them.</summary>
    private static readonly char[] WhiteSpaces = Enumerable.Range(char.MinValue, char.MaxValue + 1).Select(i => (char)i).Where(char.IsWhiteSpace).ToArray();

    public static TheoryData<string, string> AcceptedDescriptions => new()
    {
        { "Mercado", "Mercado" },
        { "  Mercado  ", "Mercado" },
        { "\t\r\nPadaria São João\u00A0", "Padaria São João" },
        { "a  b", "a  b" },
        { "a\u0007b", "a\u0007b" },
        { new string('a', 255), new string('a', 255) },
        { "  " + new string('a', 255) + "\t", new string('a', 255) }
    };

    public static TheoryData<string?, string> RejectedDescriptions
    {
        get
        {
            var data = new TheoryData<string?, string>
            {
                { null, RequiredMessage },
                { "", RequiredMessage },
                { "   ", RequiredMessage },
                { new string(WhiteSpaces), RequiredMessage },
                { new string('a', 256), TooLongMessage },
                { new string('a', 255) + "\0", TooLongMessage },
                { "a\0b", InvalidCharacterMessage },
                { "a\0", InvalidCharacterMessage },
                { "\0", InvalidCharacterMessage }
            };

            foreach (var space in WhiteSpaces)
                data.Add(space.ToString(), RequiredMessage);

            return data;
        }
    }

    [Theory]
    [MemberData(nameof(AcceptedDescriptions))]
    public void Constructor_AcceptedDescription_KeepsItWithoutTheEdgeSpaces(string description, string expected)
    {
        Assert.Equal(expected, new Description(description).Value);
    }

    [Theory]
    [MemberData(nameof(RejectedDescriptions))]
    public void Constructor_RejectedDescription_ThrowsDomainException(string? description, string message)
    {
        var exception = Assert.Throws<DomainException>(() => new Description(description));

        Assert.Equal(message, exception.Message);
    }

    [Fact]
    public void Constructor_EveryUnicodeSpace_IsRemovedFromTheEdges()
    {
        Assert.Equal(25, WhiteSpaces.Length);
        Assert.All(WhiteSpaces, space => Assert.Equal("Mercado", new Description($"{space}Mercado{space}").Value));
    }

    [Theory]
    [MemberData(nameof(AcceptedDescriptions))]
    public void TryCreate_AcceptedDescription_ReturnsTheDescriptionWithNoError(string description, string expected)
    {
        Assert.True(Description.TryCreate(description, out var created, out var error));

        Assert.Equal(expected, created.Value);
        Assert.Null(error);
    }

    [Theory]
    [MemberData(nameof(RejectedDescriptions))]
    public void TryCreate_RejectedDescription_ReturnsTheErrorWithNoDescription(string? description, string message)
    {
        Assert.False(Description.TryCreate(description, out var created, out var error));

        Assert.Null(created);
        Assert.Equal(message, error);
    }

    [Fact]
    public void MaxLength_Is255()
    {
        Assert.Equal(255, Description.MaxLength);
    }

    [Fact]
    public void Equality_ComparesTheNormalizedText()
    {
        var a = new Description("Mercado");
        var b = new Description("  Mercado ");

        Assert.Equal(a, b);
        Assert.True(a == b);
        Assert.Equal(a.GetHashCode(), b.GetHashCode());
        Assert.True(a != new Description("mercado"));
    }
}
