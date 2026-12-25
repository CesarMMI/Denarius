using Denarius.Application.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Transactions.List;

internal class ListTransactionsUseCase(ITransactionRepository transactionRepository) : IListTransactionsUseCase
{
    public async Task<ListTransactionsOutput> Execute(ListTransactionsInput input)
    {
        var month = input.DateRef is { } dateRef ? new YearMonth(dateRef.Year, dateRef.Month) : (YearMonth?)null;

        var query = new TransactionListQuery
        {
            Description = string.IsNullOrWhiteSpace(input.Description) ? null : input.Description.Trim(),
            From = month?.FirstDay,
            To = month?.LastDay,
            Type = input.Type switch
            {
                TransactionType.In => TransactionKind.In,
                TransactionType.Out => TransactionKind.Out,
                _ => TransactionKind.All
            },
            CategoryId = input.CategoryId,
            AccountId = input.AccountId,
            SortBy = input.OrderBy switch
            {
                TransactionOrderField.Description => TransactionSortField.Description,
                TransactionOrderField.Value => TransactionSortField.Value,
                TransactionOrderField.CategoryName => TransactionSortField.CategoryName,
                TransactionOrderField.AccountName => TransactionSortField.AccountName,
                _ => TransactionSortField.Date
            },
            Ascending = input.Asc
        };

        var transactions = await transactionRepository.ListAsync(query, input.ToPage());

        return new ListTransactionsOutput(transactions.Items.Select(transaction => new ListTransactionsItemOutput(transaction)).ToList(), transactions.Total);
    }
}
