using Denarius.Application.Shared;

namespace Denarius.Application.Tests.Shared;

public class YearMonthTests
{
    [Fact]
    public void TryParse_YearDashMonth_ReturnsTheMonth()
    {
        var parsed = YearMonth.TryParse("2026-09", null, out var month);

        Assert.True(parsed);
        Assert.Equal(new YearMonth(2026, 9), month);
        Assert.Equal(2026, month.Year);
        Assert.Equal(9, month.Month);
    }

    [Theory]
    [InlineData("2026-9")]
    [InlineData("2026-13")]
    [InlineData("2026-00")]
    [InlineData("09-2026")]
    [InlineData("26-09")]
    [InlineData("2026-09-01")]
    [InlineData(" 2026-09")]
    [InlineData("abc")]
    [InlineData("")]
    [InlineData(null)]
    public void TryParse_AnythingButYearDashMonth_Fails(string? value)
    {
        Assert.False(YearMonth.TryParse(value, null, out _));
    }

    [Theory]
    [InlineData(2026, 9, 1, 2026, 10)]
    [InlineData(2026, 12, 1, 2027, 1)]
    [InlineData(2026, 1, -1, 2025, 12)]
    [InlineData(2026, 2, -3, 2025, 11)]
    [InlineData(2026, 9, 0, 2026, 9)]
    public void AddMonths_MovesAcrossYears(int year, int month, int months, int expectedYear, int expectedMonth)
    {
        Assert.Equal(new YearMonth(expectedYear, expectedMonth), new YearMonth(year, month).AddMonths(months));
    }

    [Theory]
    [InlineData(1, 2, -1, 1, 1)]
    [InlineData(1, 12, -11, 1, 1)]
    [InlineData(2, 12, -23, 1, 1)]
    [InlineData(9999, 11, 1, 9999, 12)]
    [InlineData(1, 1, 9998 * 12 + 11, 9999, 12)]
    [InlineData(9999, 12, -(9998 * 12 + 11), 1, 1)]
    public void AddMonths_ReachesBothEndsOfTheCalendar(int year, int month, int months, int expectedYear, int expectedMonth)
    {
        Assert.Equal(new YearMonth(expectedYear, expectedMonth), new YearMonth(year, month).AddMonths(months));
    }

    [Theory]
    [InlineData(1, 1, -1)]
    [InlineData(1, 11, -11)]
    [InlineData(2, 11, -23)]
    [InlineData(9999, 12, 1)]
    public void AddMonths_OutsideTheCalendar_IsRefused(int year, int month, int months)
    {
        var exception = Assert.Throws<AppException>(() => new YearMonth(year, month).AddMonths(months));

        Assert.Equal("O período pedido inclui meses fora do calendário, que vai de 0001-01 a 9999-12.", exception.Message);
    }

    [Theory]
    [InlineData(2026, 9, 30)]
    [InlineData(2026, 10, 31)]
    [InlineData(2026, 2, 28)]
    [InlineData(2028, 2, 29)]
    public void DayCount_ReturnsTheDaysOfTheMonth(int year, int month, int expected)
    {
        Assert.Equal(expected, new YearMonth(year, month).DayCount);
    }

    [Theory]
    [InlineData(2026, 2, 28)]
    [InlineData(2028, 2, 29)]
    [InlineData(2026, 9, 30)]
    [InlineData(2026, 10, 31)]
    [InlineData(9999, 12, 31)]
    public void LastDay_ReturnsTheLastDayOfTheMonth(int year, int month, int expected)
    {
        Assert.Equal(new DateOnly(year, month, expected), new YearMonth(year, month).LastDay);
    }

    [Fact]
    public void FirstDay_ReturnsTheFirstDayOfTheMonth()
    {
        Assert.Equal(new DateOnly(2026, 9, 1), new YearMonth(2026, 9).FirstDay);
    }

    [Fact]
    public void FromDate_ReturnsTheMonthOfTheDay()
    {
        Assert.Equal(new YearMonth(2026, 9), YearMonth.FromDate(new DateOnly(2026, 9, 30)));
    }

    [Fact]
    public void CompareTo_OrdersChronologicallyAcrossYears()
    {
        var december = new YearMonth(2025, 12);
        var january = new YearMonth(2026, 1);

        Assert.True(december.CompareTo(january) < 0);
        Assert.True(january.CompareTo(december) > 0);
        Assert.Equal(0, january.CompareTo(new YearMonth(2026, 1)));
        Assert.True(december < january);
        Assert.True(january > december);
    }

    [Theory]
    [InlineData(2026, 9, "2026-09")]
    [InlineData(987, 1, "0987-01")]
    public void ToString_WritesYearDashMonth(int year, int month, string expected)
    {
        Assert.Equal(expected, new YearMonth(year, month).ToString());
    }

    [Theory]
    [InlineData(2026, 0)]
    [InlineData(2026, 13)]
    public void Constructor_MonthOutOfRange_Throws(int year, int month)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => new YearMonth(year, month));
    }
}
