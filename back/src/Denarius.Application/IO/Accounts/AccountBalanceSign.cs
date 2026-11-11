namespace Denarius.Application.IO.Accounts;

/// <summary>Which accounts the list keeps by the sign of their balance at the end of the month.</summary>
public enum AccountBalanceSign
{
    All,
    Positive,
    Negative,
    Zero
}
