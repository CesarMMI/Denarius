namespace Denarius.Domain.Repositories;

/// <summary>Which accounts a list keeps by the sign of their balance: all of them, or only positive, negative or zero ones.</summary>
public enum BalanceSign
{
    All,
    Positive,
    Negative,
    Zero
}
