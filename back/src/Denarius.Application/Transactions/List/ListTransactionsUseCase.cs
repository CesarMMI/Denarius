using Denarius.Domain.Transactions;

namespace Denarius.Application.Transactions.List;

internal class ListTransactionsUseCase(ITransactionRepository transactionRepository) : IListTransactionsUseCase
{
    public async Task<ListTransactionsOutput> Execute(ListTransactionsInput input)
    {
        var monthStart = input.DateRef is { } dateRef ? new DateTime(dateRef.Year, dateRef.Month, 1, 0, 0, 0, DateTimeKind.Utc) : (DateTime?)null;

        var query = new TransactionListQuery
        {
            Description = string.IsNullOrWhiteSpace(input.Description) ? null : input.Description.Trim(),
            From = monthStart,
            To = monthStart?.AddMonths(1),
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
