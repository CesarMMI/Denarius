using Denarius.Application.Accounts.List;
using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Queries;

public class AccountQueries(DenariusDbContext context) : IAccountQueries
{
    public async Task<PagedResult<AccountBalances>> ListWithBalancesAsync(AccountListQuery query, Page page)
    {
        var monthStart = query.MonthStart;
        var monthEnd = query.MonthEnd;
        var today = query.Today;

        var accounts = context.Set<Account>().AsNoTracking();

        var name = query.Name;
        if (!string.IsNullOrWhiteSpace(name))
            accounts = accounts.Where(a => EF.Functions.Unaccent(a.Name.Value).ToLower().Contains(EF.Functions.Unaccent(name).ToLower()));

        // Each balance is a correlated sum in the same command, so the filters and the ordering by a balance run in the
        // database too. The nullable sum is zero for an account without transactions in the range.
        var transactions = context.Set<Transaction>();
        var withBalances = accounts.Select(a => new
        {
            Account = a,
            Balance = transactions.Where(t => t.AccountId == a.Id && t.Date <= monthEnd).Sum(t => (decimal?)t.Value.Amount) ?? 0m,
            MonthBalance = transactions.Where(t => t.AccountId == a.Id && t.Date >= monthStart && t.Date <= monthEnd).Sum(t => (decimal?)t.Value.Amount) ?? 0m,
            CurrentBalance = transactions.Where(t => t.AccountId == a.Id && t.Date <= today).Sum(t => (decimal?)t.Value.Amount) ?? 0m,
            HasTransactions = transactions.Any(t => t.AccountId == a.Id)
        });

        if (query.WithTransaction is { } withTransaction)
            withBalances = withBalances.Where(x => x.HasTransactions == withTransaction);

        withBalances = query.BalanceSign switch
        {
            AccountBalanceSign.Positive => withBalances.Where(x => x.Balance > 0),
            AccountBalanceSign.Negative => withBalances.Where(x => x.Balance < 0),
            AccountBalanceSign.Zero => withBalances.Where(x => x.Balance == 0),
            _ => withBalances
        };

        var ordered = query.SortBy switch
        {
            AccountOrderField.Balance => withBalances.OrderBy(x => x.Balance, query.Ascending),
            AccountOrderField.MonthBalance => withBalances.OrderBy(x => x.MonthBalance, query.Ascending),
            AccountOrderField.CurrentBalance => withBalances.OrderBy(x => x.CurrentBalance, query.Ascending),
            _ => withBalances.OrderBy(x => EF.Functions.Collate(x.Account.Name.Value, DenariusDbContext.PortugueseCollation), query.Ascending)
        };

        // Ties fall back to the name, then to the oldest account, whatever the direction, and last to the id.
        var rows = await ordered
            .ThenBy(x => EF.Functions.Collate(x.Account.Name.Value, DenariusDbContext.PortugueseCollation))
            .ThenBy(x => x.Account.CreatedAt)
            .ThenById(x => x.Account.Id)
            .ToPagedResultAsync(page);

        return rows.Map(x => new AccountBalances(x.Account, x.Balance, x.MonthBalance, x.CurrentBalance, x.HasTransactions));
    }
}
