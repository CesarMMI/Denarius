using Denarius.Domain.Entities;
using Denarius.Domain.Repositories;
using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Repositories;

public class AccountRepository(DenariusDbContext context) : Repository<Account>(context), IAccountRepository
{
    public async Task<IEnumerable<AccountBalances>> ListWithBalancesAsync(AccountListQuery query)
    {
        var monthStart = query.MonthStart.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var monthEnd = monthStart.AddMonths(1);
        var tomorrow = query.Tomorrow.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);

        var accounts = Context.Set<Account>().AsNoTracking();

        var name = query.Name;
        if (!string.IsNullOrWhiteSpace(name))
            accounts = accounts.Where(a => EF.Functions.Unaccent(a.Name).ToLower().Contains(EF.Functions.Unaccent(name).ToLower()));

        // Each balance is a correlated sum in the same command, so the filters and the ordering by a balance run in the
        // database too. The nullable sum is zero for an account without transactions in the range.
        var transactions = Context.Set<Transaction>();
        var withBalances = accounts.Select(a => new
        {
            Account = a,
            Balance = transactions.Where(t => t.AccountId == a.Id && t.Date < monthEnd).Sum(t => (decimal?)t.Value) ?? 0m,
            MonthBalance = transactions.Where(t => t.AccountId == a.Id && t.Date >= monthStart && t.Date < monthEnd).Sum(t => (decimal?)t.Value) ?? 0m,
            CurrentBalance = transactions.Where(t => t.AccountId == a.Id && t.Date < tomorrow).Sum(t => (decimal?)t.Value) ?? 0m,
            HasTransactions = transactions.Any(t => t.AccountId == a.Id)
        });

        if (query.WithTransaction is { } withTransaction)
            withBalances = withBalances.Where(x => x.HasTransactions == withTransaction);

        withBalances = query.BalanceSign switch
        {
            BalanceSign.Positive => withBalances.Where(x => x.Balance > 0),
            BalanceSign.Negative => withBalances.Where(x => x.Balance < 0),
            BalanceSign.Zero => withBalances.Where(x => x.Balance == 0),
            _ => withBalances
        };

        var ordered = query.SortBy switch
        {
            AccountSortField.Balance => query.Ascending ? withBalances.OrderBy(x => x.Balance) : withBalances.OrderByDescending(x => x.Balance),
            AccountSortField.MonthBalance => query.Ascending ? withBalances.OrderBy(x => x.MonthBalance) : withBalances.OrderByDescending(x => x.MonthBalance),
            AccountSortField.CurrentBalance => query.Ascending ? withBalances.OrderBy(x => x.CurrentBalance) : withBalances.OrderByDescending(x => x.CurrentBalance),
            _ => query.Ascending
                ? withBalances.OrderBy(x => EF.Functions.Collate(x.Account.Name, DenariusDbContext.PortugueseCollation))
                : withBalances.OrderByDescending(x => EF.Functions.Collate(x.Account.Name, DenariusDbContext.PortugueseCollation))
        };

        // Ties fall back to the name, then to the oldest account, whatever the direction.
        var rows = await ordered
            .ThenBy(x => EF.Functions.Collate(x.Account.Name, DenariusDbContext.PortugueseCollation))
            .ThenBy(x => x.Account.CreatedAt)
            .ToListAsync();

        return rows.Select(x => new AccountBalances(x.Account, x.Balance, x.MonthBalance, x.CurrentBalance, x.HasTransactions)).ToList();
    }
}
