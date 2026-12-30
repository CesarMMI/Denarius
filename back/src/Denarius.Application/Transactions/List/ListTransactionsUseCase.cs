using Denarius.Application.Shared;

namespace Denarius.Application.Transactions.List;

internal class ListTransactionsUseCase(ITransactionQueries transactionQueries) : IListTransactionsUseCase
{
    public async Task<ListTransactionsOutput> Execute(ListTransactionsInput input)
    {
        var month = input.DateRef is { } dateRef ? YearMonth.FromDate(dateRef) : (YearMonth?)null;

        var query = new TransactionListQuery
        {
            Description = input.Description.ToSearchText(),
            From = month?.FirstDay,
            To = month?.LastDay,
            Type = input.Type,
            CategoryId = input.CategoryId,
            AccountId = input.AccountId,
            SortBy = input.OrderBy,
            Ascending = input.Asc
        };

        var transactions = await transactionQueries.ListAsync(query, input.ToPage());

        return new ListTransactionsOutput(transactions.Items.Select(transaction => new ListTransactionsItemOutput(transaction)).ToList(), transactions.Total);
    }
}
