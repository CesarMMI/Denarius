using Denarius.Domain.Shared;

namespace Denarius.Domain.Transactions;

public class Transaction : Entity
{
    public Description Description { get; private set; }
    public DateOnly Date { get; private set; }
    public Money Value { get; private set; }
    public Guid CategoryId { get; private set; }
    public Guid AccountId { get; private set; }

    /// <summary>
    /// A new transaction, registered now or at <paramref name="createdAt"/>. Transactions registered together use it to
    /// keep their order, since the creation time breaks ties in the listing.
    /// </summary>
    public Transaction(Description description, DateOnly date, Money value, Guid categoryId, Guid accountId, DateTime? createdAt = null) : base(createdAt ?? DateTime.UtcNow)
    {
        Description = description;
        Date = ValidateDate(date);
        Value = value;
        CategoryId = ValidateCategoryId(categoryId);
        AccountId = ValidateAccountId(accountId);
    }

    /// <summary>For the persistence to read a saved transaction.</summary>
    private Transaction()
    {
        Description = null!;
        Value = null!;
    }

    public void Update(Description description, DateOnly date, Money value, Guid categoryId, Guid accountId)
    {
        // Every field is checked before any of them changes, so a refused update leaves the transaction as it was.
        var validDate = ValidateDate(date);
        var validCategoryId = ValidateCategoryId(categoryId);
        var validAccountId = ValidateAccountId(accountId);

        Description = description;
        Date = validDate;
        Value = value;
        CategoryId = validCategoryId;
        AccountId = validAccountId;
        MarkAsUpdated();
    }

    /// <summary>The date is a calendar day, with no time or time zone.</summary>
    private static DateOnly ValidateDate(DateOnly date)
    {
        if (date == default)
            throw new DomainException("A data da transação é obrigatória.");

        return date;
    }

    private static Guid ValidateCategoryId(Guid categoryId)
    {
        if (categoryId == Guid.Empty)
            throw new DomainException("A categoria da transação é obrigatória.");

        return categoryId;
    }

    private static Guid ValidateAccountId(Guid accountId)
    {
        if (accountId == Guid.Empty)
            throw new DomainException("A conta da transação é obrigatória.");

        return accountId;
    }
}
