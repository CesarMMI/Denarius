namespace Denarius.Application.Accounts.Delete;

/// <summary>
/// The account to delete and what to do with its transactions: delete them too, or move them to another account. At most one of
/// the two, and, for an account with transactions, one of them.
/// </summary>
public record DeleteAccountInput(Guid Id, bool DeleteTransactions = false, Guid? MoveTransactionsTo = null);
