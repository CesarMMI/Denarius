using Denarius.Application.Shared;

namespace Denarius.Application.Reports.ListMonthlyTransactions;

internal class ListMonthlyTransactionsUseCase(IReportQueries reportQueries, TimeProvider timeProvider) : IListMonthlyTransactionsUseCase
{
    public async Task<IEnumerable<ListMonthlyTransactionsItemOutput>> Execute(ListMonthlyTransactionsInput input)
    {
        var month = input.Month ?? YearMonth.FromDate(timeProvider.GetTodayInSaoPaulo());

        var transactions = await reportQueries.ListTransactionsAsync(month.FirstDay, month.LastDay);

        return transactions.Select(transaction => new ListMonthlyTransactionsItemOutput(transaction)).ToList();
    }
}
