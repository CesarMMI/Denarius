using System.Globalization;
using Denarius.Domain.Shared;

namespace Denarius.Domain.Tests.Shared;

public class MessageNumbersTests
{
    /// <summary>A culture that writes "2'000" and "1'234*50", to show that the one of the server does not count.</summary>
    private static CultureInfo OtherCulture()
    {
        var culture = (CultureInfo)CultureInfo.InvariantCulture.Clone();
        culture.NumberFormat.NumberGroupSeparator = "'";
        culture.NumberFormat.NumberDecimalSeparator = "*";

        return culture;
    }

    [Theory]
    [InlineData(5, "5")]
    [InlineData(255, "255")]
    [InlineData(2000, "2.000")]
    [InlineData(1000000, "1.000.000")]
    public void ToMessage_Integer_SeparatesTheThousandsWithADot(int value, string expected)
    {
        CultureInfo.CurrentCulture = OtherCulture();

        Assert.Equal(expected, value.ToMessage());
    }

    [Fact]
    public void ToMessage_Decimal_HasTwoPlacesAfterAComma()
    {
        CultureInfo.CurrentCulture = OtherCulture();

        Assert.Equal("1.234,50", 1234.5m.ToMessage());
    }
}
