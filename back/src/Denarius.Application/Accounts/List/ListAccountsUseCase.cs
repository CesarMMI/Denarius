using Denarius.Application.Shared;
using Denarius.Domain.Accounts;

namespace Denarius.Application.Accounts.List;

internal class ListAccountsUseCase(IAccountRepository accountRepository, TimeProvider timeProvider) : IListAccountsUseCase
{
    public async Task<ListAccountsOutput> Execute(ListAccountsInput input)
    {
        var today = timeProvider.GetTodayInSaoPaulo();
        // Only the year and the month of the date count, whatever its kind.
        var month = input.DateRef is { } dateRef ? new YearMonth(dateRef.Year, dateRef.Month) : YearMonth.FromDate(today);

        var name = input.Name?.Trim();

        var accounts = await accountRepository.ListWithBalancesAsync(new AccountListQuery
        {
            MonthStart = month.FirstDay,
            MonthEnd = month.LastDay,
            Today = today,
            Name = string.IsNullOrEmpty(name) ? null : name,
            WithTransaction = input.WithTransaction,
            BalanceSign = input.BalanceSign switch
            {
                AccountBalanceSign.Positive => BalanceSign.Positive,
                AccountBalanceSign.Negative => BalanceSign.Negative,
                AccountBalanceSign.Zero => BalanceSign.Zero,
                _ => BalanceSign.All
            },
            SortBy = input.OrderBy switch
            {
                AccountOrderField.Balance => AccountSortField.Balance,
                AccountOrderField.MonthBalance => AccountSortField.MonthBalance,
                AccountOrderField.CurrentBalance => AccountSortField.CurrentBalance,
                _ => AccountSortField.Name
            },
            Ascending = input.Asc
        }, input.ToPage());

        return new ListAccountsOutput(accounts.Items.Select(a => new ListAccountsItemOutput(a.Account, a.Balance, a.MonthBalance, a.CurrentBalance, canDelete: !a.HasTransactions)).ToList(), accounts.Total);
    }
}
