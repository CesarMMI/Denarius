using System.Globalization;
using Denarius.Domain.Shared;

namespace Denarius.Domain.Tests.Shared;

public class MoneyTests
{
    private static decimal Parse(string amount) => decimal.Parse(amount, CultureInfo.InvariantCulture);

    public static TheoryData<string> AcceptedAmounts => new("150.75", "-50", "0.01", "-0.01", "9999999999999.99", "-9999999999999.99", "10.120");

    public static TheoryData<string, string> RejectedAmounts => new()
    {
        { "0", "O valor da transação não pode ser zero." },
        { "0.001", "O valor da transação não pode ter mais que duas casas decimais." },
        { "-0.001", "O valor da transação não pode ter mais que duas casas decimais." },
        { "0.009", "O valor da transação não pode ter mais que duas casas decimais." },
        { "10.005", "O valor da transação não pode ter mais que duas casas decimais." },
        { "10.125", "O valor da transação não pode ter mais que duas casas decimais." },
        { "12345678901234567.891", "O valor da transação não pode ter mais que duas casas decimais." },
        { "10000000000000", "O valor da transação não pode passar de 9.999.999.999.999,99, para mais ou para menos." },
        { "-10000000000000", "O valor da transação não pode passar de 9.999.999.999.999,99, para mais ou para menos." },
        { "12345678901234567.89", "O valor da transação não pode passar de 9.999.999.999.999,99, para mais ou para menos." }
    };

    [Theory]
    [MemberData(nameof(AcceptedAmounts))]
    public void Constructor_AcceptedAmount_KeepsTheAmount(string amount)
    {
        Assert.Equal(Parse(amount), new Money(Parse(amount)).Amount);
    }

    [Theory]
    [MemberData(nameof(RejectedAmounts))]
    public void Constructor_RejectedAmount_ThrowsDomainException(string amount, string message)
    {
        var exception = Assert.Throws<DomainException>(() => new Money(Parse(amount)));

        Assert.Equal(message, exception.Message);
    }

    [Theory]
    [MemberData(nameof(AcceptedAmounts))]
    public void TryCreate_AcceptedAmount_ReturnsTheMoneyWithNoError(string amount)
    {
        Assert.True(Money.TryCreate(Parse(amount), out var money, out var error));

        Assert.Equal(Parse(amount), money.Amount);
        Assert.Null(error);
    }

    [Theory]
    [MemberData(nameof(RejectedAmounts))]
    public void TryCreate_RejectedAmount_ReturnsTheErrorWithNoMoney(string amount, string message)
    {
        Assert.False(Money.TryCreate(Parse(amount), out var money, out var error));

        Assert.Null(money);
        Assert.Equal(message, error);
    }

    [Fact]
    public void MaxAbsolute_IsThirteenIntegerDigitsWithCents()
    {
        Assert.Equal(9_999_999_999_999.99m, Money.MaxAbsolute);
    }

    [Fact]
    public void Equality_ComparesTheAmount()
    {
        var a = new Money(10.1m);
        var b = new Money(10.10m);

        Assert.Equal(a, b);
        Assert.True(a == b);
        Assert.Equal(a.GetHashCode(), b.GetHashCode());
        Assert.True(a != new Money(-10.1m));
    }
}
