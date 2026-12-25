using Denarius.Application.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Reports.ListMonthlyTransactions;

internal class ListMonthlyTransactionsUseCase(ITransactionRepository transactionRepository, TimeProvider timeProvider) : IListMonthlyTransactionsUseCase
{
    public async Task<IEnumerable<ListMonthlyTransactionsItemOutput>> Execute(ListMonthlyTransactionsInput input)
    {
        var month = input.Month ?? YearMonth.FromDate(timeProvider.GetTodayInSaoPaulo());

        var transactions = await transactionRepository.GetWithCategoryAsync(month.FirstDay, month.AddMonths(1).FirstDay);

        // Every transaction of the month, newest first; on the same date, the one recorded last comes first.
        return transactions
            .OrderByDescending(t => t.Transaction.Date)
            .ThenByDescending(t => t.Transaction.CreatedAt)
            .Select(t => new ListMonthlyTransactionsItemOutput(t.Transaction, t.Category))
            .ToList();
    }
}
