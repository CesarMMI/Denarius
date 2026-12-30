using Denarius.Application.Shared;

namespace Denarius.Application.Accounts.List;

internal class ListAccountsUseCase(IAccountQueries accountQueries, TimeProvider timeProvider) : IListAccountsUseCase
{
    public async Task<ListAccountsOutput> Execute(ListAccountsInput input)
    {
        var today = timeProvider.GetTodayInSaoPaulo();
        // Only the year and the month of the date count.
        var month = input.DateRef is { } dateRef ? YearMonth.FromDate(dateRef) : YearMonth.FromDate(today);

        var accounts = await accountQueries.ListWithBalancesAsync(new AccountListQuery
        {
            MonthStart = month.FirstDay,
            MonthEnd = month.LastDay,
            Today = today,
            Name = input.Name.ToSearchText(),
            WithTransaction = input.WithTransaction,
            BalanceSign = input.BalanceSign,
            SortBy = input.OrderBy,
            Ascending = input.Asc
        }, input.ToPage());

        return new ListAccountsOutput(accounts.Items.Select(a => new ListAccountsItemOutput(a.Account, a.Balance, a.MonthBalance, a.CurrentBalance, canDelete: !a.HasTransactions)).ToList(), accounts.Total);
    }
}
