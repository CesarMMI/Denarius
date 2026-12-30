using Denarius.Domain.Accounts;

namespace Denarius.Application.Accounts.List;

/// <summary>An account with the sums of its transactions, as <see cref="IAccountQueries.ListWithBalancesAsync"/> gives it.</summary>
/// <param name="Balance">Every transaction dated before the end of the month asked for, future ones included.</param>
/// <param name="MonthBalance">Only the transactions dated in the month asked for.</param>
/// <param name="CurrentBalance">Every transaction dated up to today.</param>
/// <param name="HasTransactions">Whether the account has any transaction, of any date.</param>
public record AccountBalances(Account Account, decimal Balance, decimal MonthBalance, decimal CurrentBalance, bool HasTransactions);
