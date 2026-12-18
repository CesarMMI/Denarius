using Denarius.Application.IO;
using Denarius.Application.IO.Transactions;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Transactions.List;

internal class ListTransactionsUseCase(ITransactionRepository transactionRepository) : IListTransactionsUseCase
{
    public async Task<PagedOutput<TransactionOutput>> Execute(ListTransactionsInput input)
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
            Ascending = input.Ascending
        };

        var transactions = await transactionRepository.ListAsync(query, input.Page.ToPage());

        return PagedOutput<TransactionOutput>.From(transactions, transaction => new TransactionOutput(transaction));
    }
}
