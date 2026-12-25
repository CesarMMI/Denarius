using System.Globalization;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Domain.Tests.Transactions;

public class TransactionTests
{
    private static DateOnly ValidDate => new(2026, 8, 14);
    private static Guid ValidCategoryId => Guid.NewGuid();
    private static Guid ValidAccountId => Guid.NewGuid();

    [Fact]
    public void Constructor_ValidFields_CreatesTransaction()
    {
        var categoryId = ValidCategoryId;

        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), categoryId, ValidAccountId);

        Assert.NotEqual(Guid.Empty, transaction.Id);
        Assert.Equal("Mercado", transaction.Description.Value);
        Assert.Equal(ValidDate, transaction.Date);
        Assert.Equal(150.75m, transaction.Value.Amount);
        Assert.Equal(categoryId, transaction.CategoryId);
        Assert.True((transaction.UpdatedAt - transaction.CreatedAt).Duration() < TimeSpan.FromSeconds(1));
    }

    [Fact]
    public void Constructor_DescriptionWithSurroundingWhitespace_TrimsDescription()
    {
        var transaction = new Transaction(new Description("  Mercado  "), ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId);

        Assert.Equal("Mercado", transaction.Description.Value);
    }

    [Fact]
    public void Constructor_DefaultDate_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => new Transaction(new Description("Mercado"), default, new Money(150.75m), ValidCategoryId, ValidAccountId));

        Assert.Equal("A data da transação é obrigatória.", exception.Message);
    }

    [Theory]
    [InlineData("0001-01-02")]
    [InlineData("2026-11-30")]
    [InlineData("9999-12-31")]
    public void Constructor_AnyDayOfTheCalendarButTheFirst_KeepsTheDay(string day)
    {
        var date = DateOnly.ParseExact(day, "yyyy-MM-dd", CultureInfo.InvariantCulture);

        var transaction = new Transaction(new Description("Mercado"), date, new Money(150.75m), ValidCategoryId, ValidAccountId);

        Assert.Equal(date, transaction.Date);
    }

    [Fact]
    public void Constructor_NegativeValue_CreatesTransaction()
    {
        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(-50m), ValidCategoryId, ValidAccountId);

        Assert.Equal(-50m, transaction.Value.Amount);
    }

    [Fact]
    public void Constructor_EmptyCategoryId_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), Guid.Empty, ValidAccountId));
    }

    [Fact]
    public void Update_ValidFields_UpdatesFieldsAndTimestamp()
    {
        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId);
        var newDate = ValidDate.AddDays(1);
        var newCategoryId = Guid.NewGuid();

        transaction.Update(new Description("Farmácia"), newDate, new Money(42.5m), newCategoryId, ValidAccountId);

        Assert.Equal("Farmácia", transaction.Description.Value);
        Assert.Equal(newDate, transaction.Date);
        Assert.Equal(42.5m, transaction.Value.Amount);
        Assert.Equal(newCategoryId, transaction.CategoryId);
        Assert.True(transaction.UpdatedAt >= transaction.CreatedAt);
    }

    [Theory]
    [InlineData("0001-01-02")]
    [InlineData("9999-12-31")]
    public void Update_AnyDayOfTheCalendarButTheFirst_ChangesToTheDay(string day)
    {
        var date = DateOnly.ParseExact(day, "yyyy-MM-dd", CultureInfo.InvariantCulture);
        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId);

        transaction.Update(new Description("Mercado"), date, new Money(150.75m), transaction.CategoryId, transaction.AccountId);

        Assert.Equal(date, transaction.Date);
    }

    [Fact]
    public void Update_DefaultDate_ThrowsDomainException()
    {
        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId);

        var exception = Assert.Throws<DomainException>(() => transaction.Update(new Description("Mercado"), default, new Money(150.75m), transaction.CategoryId, transaction.AccountId));

        Assert.Equal("A data da transação é obrigatória.", exception.Message);
        Assert.Equal(ValidDate, transaction.Date);
    }

    [Fact]
    public void Update_EmptyCategoryId_ThrowsDomainExceptionAndKeepsOriginalState()
    {
        var categoryId = ValidCategoryId;
        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), categoryId, ValidAccountId);

        Assert.Throws<DomainException>(() => transaction.Update(new Description("Mercado"), ValidDate, new Money(150.75m), Guid.Empty, ValidAccountId));
        Assert.Equal(categoryId, transaction.CategoryId);
    }

    [Fact]
    public void Constructor_ValidAccountId_KeepsAccountId()
    {
        var accountId = ValidAccountId;

        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), ValidCategoryId, accountId);

        Assert.Equal(accountId, transaction.AccountId);
    }

    [Fact]
    public void Constructor_EmptyAccountId_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), ValidCategoryId, Guid.Empty));

        Assert.Equal("A conta da transação é obrigatória.", exception.Message);
    }

    [Fact]
    public void Update_OtherAccountId_MovesTransactionToThatAccount()
    {
        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId);
        var newAccountId = Guid.NewGuid();

        transaction.Update(new Description("Mercado"), ValidDate, new Money(150.75m), transaction.CategoryId, newAccountId);

        Assert.Equal(newAccountId, transaction.AccountId);
    }

    [Fact]
    public void Update_EmptyAccountId_ThrowsDomainExceptionAndKeepsOriginalState()
    {
        var accountId = ValidAccountId;
        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), ValidCategoryId, accountId);

        Assert.Throws<DomainException>(() => transaction.Update(new Description("Mercado"), ValidDate, new Money(150.75m), transaction.CategoryId, Guid.Empty));
        Assert.Equal(accountId, transaction.AccountId);
    }

    [Theory]
    [InlineData("description")]
    [InlineData("date")]
    [InlineData("categoryId")]
    [InlineData("accountId")]
    public void Update_OneInvalidField_KeepsTheWholeTransaction(string invalidField)
    {
        var categoryId = ValidCategoryId;
        var accountId = ValidAccountId;
        var createdAt = new DateTime(2026, 8, 15, 0, 0, 0, DateTimeKind.Utc);
        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(150.75m), categoryId, accountId, createdAt);

        Assert.Throws<DomainException>(() => transaction.Update(
            new Description(invalidField == "description" ? "   " : "Farmácia"),
            invalidField == "date" ? default : ValidDate.AddDays(1),
            new Money(42.5m),
            invalidField == "categoryId" ? Guid.Empty : Guid.NewGuid(),
            invalidField == "accountId" ? Guid.Empty : Guid.NewGuid()));

        Assert.Equal("Mercado", transaction.Description.Value);
        Assert.Equal(ValidDate, transaction.Date);
        Assert.Equal(150.75m, transaction.Value.Amount);
        Assert.Equal(categoryId, transaction.CategoryId);
        Assert.Equal(accountId, transaction.AccountId);
        Assert.Equal(createdAt, transaction.UpdatedAt);
    }

    [Fact]
    public void Constructor_WithCreatedAt_UsesItAsCreationAndUpdateTime()
    {
        var createdAt = new DateTime(2026, 12, 2, 13, 45, 10, 123, 456, DateTimeKind.Utc);
        var categoryId = ValidCategoryId;
        var accountId = ValidAccountId;

        var transaction = new Transaction(new Description("Mercado"), ValidDate, new Money(-150.75m), categoryId, accountId, createdAt);

        Assert.NotEqual(Guid.Empty, transaction.Id);
        Assert.Equal("Mercado", transaction.Description.Value);
        Assert.Equal(ValidDate, transaction.Date);
        Assert.Equal(-150.75m, transaction.Value.Amount);
        Assert.Equal(categoryId, transaction.CategoryId);
        Assert.Equal(accountId, transaction.AccountId);
        Assert.Equal(createdAt, transaction.CreatedAt);
        Assert.Equal(createdAt, transaction.UpdatedAt);
    }

    [Fact]
    public void Constructor_WithCreatedAt_AppliesTheSameRules()
    {
        var createdAt = new DateTime(2026, 12, 2, 0, 0, 0, DateTimeKind.Utc);

        Assert.Throws<DomainException>(() => new Transaction(new Description("Mercado"), default, new Money(10m), ValidCategoryId, ValidAccountId, createdAt));
        Assert.Throws<DomainException>(() => new Transaction(new Description(new string('a', Description.MaxLength + 1)), ValidDate, new Money(10m), ValidCategoryId, ValidAccountId, createdAt));
        Assert.Throws<DomainException>(() => new Transaction(new Description("Mercado"), ValidDate, new Money(10m), Guid.Empty, ValidAccountId, createdAt));
        Assert.Throws<DomainException>(() => new Transaction(new Description("Mercado"), ValidDate, new Money(10m), ValidCategoryId, Guid.Empty, createdAt));
    }

    [Fact]
    public void Constructor_WithCreatedAt_KeepsTheDescriptionWithoutTheEdgeSpaces()
    {
        var createdAt = new DateTime(2026, 12, 2, 0, 0, 0, DateTimeKind.Utc);

        var transaction = new Transaction(new Description("  Mercado  "), ValidDate, new Money(10m), ValidCategoryId, ValidAccountId, createdAt);

        Assert.Equal("Mercado", transaction.Description.Value);
    }
}
