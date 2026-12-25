using System.Globalization;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Domain.Tests.Transactions;

public class TransactionTests
{
    private static DateTime ValidDate => new(2026, 8, 14, 0, 0, 0, DateTimeKind.Utc);
    private static Guid ValidCategoryId => Guid.NewGuid();
    private static Guid ValidAccountId => Guid.NewGuid();

    [Fact]
    public void Constructor_ValidFields_CreatesTransaction()
    {
        var categoryId = ValidCategoryId;

        var transaction = new Transaction("Mercado", ValidDate, new Money(150.75m), categoryId, ValidAccountId);

        Assert.NotEqual(Guid.Empty, transaction.Id);
        Assert.Equal("Mercado", transaction.Description);
        Assert.Equal(ValidDate, transaction.Date);
        Assert.Equal(150.75m, transaction.Value.Amount);
        Assert.Equal(categoryId, transaction.CategoryId);
        Assert.True((transaction.UpdatedAt - transaction.CreatedAt).Duration() < TimeSpan.FromSeconds(1));
    }

    [Fact]
    public void Constructor_DescriptionWithSurroundingWhitespace_TrimsDescription()
    {
        var transaction = new Transaction("  Mercado  ", ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId);

        Assert.Equal("Mercado", transaction.Description);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public void Constructor_EmptyOrWhitespaceDescription_NormalizesToNull(string? description)
    {
        var transaction = new Transaction(description, ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId);

        Assert.Null(transaction.Description);
    }

    [Fact]
    public void Constructor_DescriptionLongerThanMaxLength_ThrowsDomainException()
    {
        var description = new string('a', Transaction.DescriptionMaxLength + 1);

        Assert.Throws<DomainException>(() => new Transaction(description, ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId));
    }

    [Fact]
    public void Constructor_DefaultDate_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => new Transaction("Mercado", default, new Money(150.75m), ValidCategoryId, ValidAccountId));
    }

    [Theory]
    [InlineData(DateTimeKind.Unspecified)]
    [InlineData(DateTimeKind.Local)]
    [InlineData(DateTimeKind.Utc)]
    public void Constructor_DateOfAnyKind_KeepsTheDayAndTimeAsWrittenInUtc(DateTimeKind kind)
    {
        var transaction = new Transaction("Mercado", new DateTime(2026, 1, 1, 15, 30, 0, kind), new Money(150.75m), ValidCategoryId, ValidAccountId);

        Assert.Equal(new DateTime(2026, 1, 1, 15, 30, 0), transaction.Date);
        Assert.Equal(DateTimeKind.Utc, transaction.Date.Kind);
    }

    [Fact]
    public void Constructor_NegativeValue_CreatesTransaction()
    {
        var transaction = new Transaction("Mercado", ValidDate, new Money(-50m), ValidCategoryId, ValidAccountId);

        Assert.Equal(-50m, transaction.Value.Amount);
    }

    [Fact]
    public void Constructor_EmptyCategoryId_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => new Transaction("Mercado", ValidDate, new Money(150.75m), Guid.Empty, ValidAccountId));
    }

    [Fact]
    public void Update_ValidFields_UpdatesFieldsAndTimestamp()
    {
        var transaction = new Transaction("Mercado", ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId);
        var newDate = ValidDate.AddDays(1);
        var newCategoryId = Guid.NewGuid();

        transaction.Update("Farmácia", newDate, new Money(42.5m), newCategoryId, ValidAccountId);

        Assert.Equal("Farmácia", transaction.Description);
        Assert.Equal(newDate, transaction.Date);
        Assert.Equal(42.5m, transaction.Value.Amount);
        Assert.Equal(newCategoryId, transaction.CategoryId);
        Assert.True(transaction.UpdatedAt >= transaction.CreatedAt);
    }

    [Theory]
    [InlineData(DateTimeKind.Unspecified)]
    [InlineData(DateTimeKind.Local)]
    public void Update_DateOfAnyKind_KeepsTheDayAndTimeAsWrittenInUtc(DateTimeKind kind)
    {
        var transaction = new Transaction("Mercado", ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId);

        transaction.Update("Mercado", new DateTime(2026, 1, 2, 23, 59, 59, kind), new Money(150.75m), transaction.CategoryId, transaction.AccountId);

        Assert.Equal(new DateTime(2026, 1, 2, 23, 59, 59), transaction.Date);
        Assert.Equal(DateTimeKind.Utc, transaction.Date.Kind);
    }

    [Fact]
    public void Update_EmptyCategoryId_ThrowsDomainExceptionAndKeepsOriginalState()
    {
        var categoryId = ValidCategoryId;
        var transaction = new Transaction("Mercado", ValidDate, new Money(150.75m), categoryId, ValidAccountId);

        Assert.Throws<DomainException>(() => transaction.Update("Mercado", ValidDate, new Money(150.75m), Guid.Empty, ValidAccountId));
        Assert.Equal(categoryId, transaction.CategoryId);
    }

    [Fact]
    public void Constructor_ValidAccountId_KeepsAccountId()
    {
        var accountId = ValidAccountId;

        var transaction = new Transaction("Mercado", ValidDate, new Money(150.75m), ValidCategoryId, accountId);

        Assert.Equal(accountId, transaction.AccountId);
    }

    [Fact]
    public void Constructor_EmptyAccountId_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => new Transaction("Mercado", ValidDate, new Money(150.75m), ValidCategoryId, Guid.Empty));

        Assert.Equal("A conta da transação é obrigatória.", exception.Message);
    }

    [Fact]
    public void Update_OtherAccountId_MovesTransactionToThatAccount()
    {
        var transaction = new Transaction("Mercado", ValidDate, new Money(150.75m), ValidCategoryId, ValidAccountId);
        var newAccountId = Guid.NewGuid();

        transaction.Update("Mercado", ValidDate, new Money(150.75m), transaction.CategoryId, newAccountId);

        Assert.Equal(newAccountId, transaction.AccountId);
    }

    [Fact]
    public void Update_EmptyAccountId_ThrowsDomainExceptionAndKeepsOriginalState()
    {
        var accountId = ValidAccountId;
        var transaction = new Transaction("Mercado", ValidDate, new Money(150.75m), ValidCategoryId, accountId);

        Assert.Throws<DomainException>(() => transaction.Update("Mercado", ValidDate, new Money(150.75m), transaction.CategoryId, Guid.Empty));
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
        var transaction = new Transaction("Mercado", ValidDate, new Money(150.75m), categoryId, accountId, createdAt);

        Assert.Throws<DomainException>(() => transaction.Update(
            invalidField == "description" ? new string('a', Transaction.DescriptionMaxLength + 1) : "Farmácia",
            invalidField == "date" ? default : ValidDate.AddDays(1),
            new Money(42.5m),
            invalidField == "categoryId" ? Guid.Empty : Guid.NewGuid(),
            invalidField == "accountId" ? Guid.Empty : Guid.NewGuid()));

        Assert.Equal("Mercado", transaction.Description);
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

        var transaction = new Transaction("Mercado", ValidDate, new Money(-150.75m), categoryId, accountId, createdAt);

        Assert.NotEqual(Guid.Empty, transaction.Id);
        Assert.Equal("Mercado", transaction.Description);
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

        Assert.Throws<DomainException>(() => new Transaction("Mercado", default, new Money(10m), ValidCategoryId, ValidAccountId, createdAt));
        Assert.Throws<DomainException>(() => new Transaction(new string('a', Transaction.DescriptionMaxLength + 1), ValidDate, new Money(10m), ValidCategoryId, ValidAccountId, createdAt));
        Assert.Throws<DomainException>(() => new Transaction("Mercado", ValidDate, new Money(10m), Guid.Empty, ValidAccountId, createdAt));
        Assert.Throws<DomainException>(() => new Transaction("Mercado", ValidDate, new Money(10m), ValidCategoryId, Guid.Empty, createdAt));
    }

    [Fact]
    public void Constructor_WithCreatedAt_TrimsAndNormalizesTheDescription()
    {
        var createdAt = new DateTime(2026, 12, 2, 0, 0, 0, DateTimeKind.Utc);

        Assert.Equal("Mercado", new Transaction("  Mercado  ", ValidDate, new Money(10m), ValidCategoryId, ValidAccountId, createdAt).Description);
        Assert.Null(new Transaction("   ", ValidDate, new Money(10m), ValidCategoryId, ValidAccountId, createdAt).Description);
    }

    [Theory]
    [InlineData("  Mercado  ", "Mercado")]
    [InlineData("   ", null)]
    [InlineData("", null)]
    [InlineData(null, null)]
    public void ValidateDescription_AcceptedDescription_ReturnsTheNormalizedDescription(string? description, string? expected)
    {
        Assert.Equal(expected, Transaction.ValidateDescription(description));
    }

    [Fact]
    public void ValidateDescription_LongerThanMaxLength_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => Transaction.ValidateDescription(new string('a', Transaction.DescriptionMaxLength + 1)));

        Assert.Equal("A descrição da transação não pode ter mais que 255 caracteres.", exception.Message);
        Assert.Equal(Transaction.DescriptionMaxLength, Transaction.ValidateDescription(new string('a', Transaction.DescriptionMaxLength))!.Length);
    }

    [Fact]
    public void ValidateDate_DefaultDate_ThrowsDomainException()
    {
        var exception = Assert.Throws<DomainException>(() => Transaction.ValidateDate(default));

        Assert.Equal("A data da transação é obrigatória.", exception.Message);
        Assert.Equal(ValidDate, Transaction.ValidateDate(ValidDate));
    }

    [Theory]
    [InlineData(DateTimeKind.Unspecified)]
    [InlineData(DateTimeKind.Local)]
    [InlineData(DateTimeKind.Utc)]
    public void ValidateDate_DateOfAnyKind_ReturnsTheDayAndTimeAsWrittenInUtc(DateTimeKind kind)
    {
        var date = Transaction.ValidateDate(new DateTime(2026, 1, 1, 0, 0, 0, kind));

        Assert.Equal(new DateTime(2026, 1, 1), date);
        Assert.Equal(DateTimeKind.Utc, date.Kind);
    }
}
