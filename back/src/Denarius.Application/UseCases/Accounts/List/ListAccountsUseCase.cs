using Denarius.Application.IO;
using Denarius.Application.IO.Accounts;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Accounts.List;

internal class ListAccountsUseCase(IAccountRepository accountRepository, TimeProvider timeProvider) : IListAccountsUseCase
{
    public async Task<PagedOutput<AccountOutput>> Execute(ListAccountsInput input)
    {
        var today = timeProvider.GetTodayInSaoPaulo();
        // Only the year and the month of the date count, whatever its kind.
        var monthStart = input.DateRef is { } dateRef ? new DateOnly(dateRef.Year, dateRef.Month, 1) : new DateOnly(today.Year, today.Month, 1);

        var name = input.Name?.Trim();

        var accounts = await accountRepository.ListWithBalancesAsync(new AccountListQuery
        {
            MonthStart = monthStart,
            Tomorrow = today.AddDays(1),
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
            Ascending = input.Ascending
        }, input.Page.ToPage());

        return PagedOutput<AccountOutput>.From(accounts, a => new AccountOutput(a.Account, a.Balance, a.MonthBalance, a.CurrentBalance, canDelete: !a.HasTransactions));
    }
}
