using Denarius.Application.Exceptions;
using Denarius.Application.IO.Transactions;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Transactions.CheckBatch;

internal class CheckTransactionBatchUseCase(ITransactionRepository transactionRepository) : ICheckTransactionBatchUseCase
{
    private readonly TransactionDuplicateMatcher matcher = new(transactionRepository);

    public async Task<TransactionBatchDuplicatesOutput> Execute(CheckTransactionBatchInput input)
    {
        var items = input.Items;
        if (items is null || items.Count is 0 or > TransactionBatch.MaxItems)
            throw new AppException("O lote deve ter de 1 a 2.000 transações.");

        var keys = ToKeys(items);

        var duplicates = await matcher.MatchAsync(keys);

        return new TransactionBatchDuplicatesOutput(duplicates);
    }

    /// <summary>What each item is compared by, in the batch order; a batch with incomplete items is refused as a whole.</summary>
    private static List<TransactionDuplicateKey> ToKeys(IReadOnlyList<CheckTransactionBatchItemInput?> items)
    {
        var keys = new List<TransactionDuplicateKey>(items.Count);
        var errors = new Dictionary<string, string[]>();

        for (var i = 0; i < items.Count; i++)
        {
            if (items[i] is not { } item)
            {
                errors[TransactionBatch.ItemKey(i)] = ["O item do lote é obrigatório."];
                continue;
            }

            var messages = new List<string>();
            if (item.AccountId is null || item.AccountId == Guid.Empty)
                messages.Add("A conta da transação é obrigatória.");
            if (item.Date is null || item.Date.Value.DateTime == default)
                messages.Add("A data da transação é obrigatória.");
            if (item.Value is null)
                messages.Add("O valor da transação é obrigatório.");

            if (messages.Count > 0)
                errors[TransactionBatch.ItemKey(i)] = [.. messages];
            else
                // The calendar day as written, whatever the time and the offset of the date.
                keys.Add(new TransactionDuplicateKey(item.AccountId!.Value, DateOnly.FromDateTime(item.Date!.Value.DateTime), item.Value!.Value));
        }

        if (errors.Count > 0)
            throw new BatchValidationException(errors);

        return keys;
    }
}
