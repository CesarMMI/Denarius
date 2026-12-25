using Denarius.Domain.Shared;

namespace Denarius.Domain.Transactions;

public class Transaction : Entity
{
    public const int DescriptionMaxLength = 255;
    public const decimal ValueMaxAbsolute = 9_999_999_999_999.99m;

    public string? Description { get; private set; }
    public DateTime Date { get; private set; }
    public decimal Value { get; private set; }
    public Guid CategoryId { get; private set; }
    public Guid AccountId { get; private set; }

    /// <summary>
    /// A new transaction, registered now or at <paramref name="createdAt"/>. Transactions registered together use it to
    /// keep their order, since the creation time breaks ties in the listing.
    /// </summary>
    public Transaction(string? description, DateTime date, decimal value, Guid categoryId, Guid accountId, DateTime? createdAt = null) : base(createdAt ?? DateTime.UtcNow)
    {
        Description = ValidateDescription(description);
        Date = ValidateDate(date);
        Value = ValidateValue(value);
        CategoryId = ValidateCategoryId(categoryId);
        AccountId = ValidateAccountId(accountId);
    }

    /// <summary>For the persistence to read a saved transaction.</summary>
    private Transaction()
    {
    }

    public void Update(string? description, DateTime date, decimal value, Guid categoryId, Guid accountId)
    {
        // Every field is checked before any of them changes, so a refused update leaves the transaction as it was.
        var validDescription = ValidateDescription(description);
        var validDate = ValidateDate(date);
        var validValue = ValidateValue(value);
        var validCategoryId = ValidateCategoryId(categoryId);
        var validAccountId = ValidateAccountId(accountId);

        Description = validDescription;
        Date = validDate;
        Value = validValue;
        CategoryId = validCategoryId;
        AccountId = validAccountId;
        MarkAsUpdated();
    }

    public static string? ValidateDescription(string? description)
    {
        if (string.IsNullOrWhiteSpace(description))
            return null;

        description = description.Trim();

        if (description.Length > DescriptionMaxLength)
            throw new DomainException($"A descrição da transação não pode ter mais que {DescriptionMaxLength} caracteres.");

        return description;
    }

    /// <summary>The date is a calendar day with no time zone: its day and time are kept as written, whatever the kind, and stored as UTC.</summary>
    public static DateTime ValidateDate(DateTime date)
    {
        if (date == default)
            throw new DomainException("A data da transação é obrigatória.");

        return DateTime.SpecifyKind(date, DateTimeKind.Utc);
    }

    public static decimal ValidateValue(decimal value)
    {
        if (value == 0)
            throw new DomainException("O valor da transação não pode ser zero.");

        // The column keeps two decimal places: more would be rounded without notice, and a sub-cent value would turn into zero.
        if (value != Math.Round(value, 2))
            throw new DomainException("O valor da transação não pode ter mais que duas casas decimais.");

        if (Math.Abs(value) > ValueMaxAbsolute)
            throw new DomainException("O valor da transação não pode passar de 9.999.999.999.999,99, para mais ou para menos.");

        return value;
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
