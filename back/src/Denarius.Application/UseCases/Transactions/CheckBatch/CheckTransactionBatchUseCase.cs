using Denarius.Application.Exceptions;
using Denarius.Application.IO.Transactions;
using Denarius.Domain.Entities;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Transactions.CheckBatch;

internal class CheckTransactionBatchUseCase(ITransactionRepository transactionRepository) : ICheckTransactionBatchUseCase
{
    public async Task<TransactionBatchDuplicatesOutput> Execute(CheckTransactionBatchInput input)
    {
        var items = input.Items;
        if (items is null || items.Count is 0 or > TransactionBatch.MaxItems)
            throw new AppException("O lote deve ter de 1 a 2.000 transações.");

        var keys = ToKeys(items);

        var registered = await transactionRepository.ListForDuplicateCheckAsync(
            keys.Select(k => k.AccountId).Distinct().ToList(),
            keys.Min(k => k.Day),
            keys.Max(k => k.Day),
            keys.Select(k => k.Value).Distinct().ToList());

        // Each registered transaction matches one item at most: the items take them in the batch order, the one
        // registered first going first.
        var queues = registered
            .GroupBy(t => new Key(t.AccountId, DateOnly.FromDateTime(t.Date), t.Value))
            .ToDictionary(g => g.Key, g => new Queue<Transaction>(g));

        var duplicates = new List<TransactionBatchDuplicateOutput>();
        for (var i = 0; i < keys.Count; i++)
        {
            if (queues.TryGetValue(keys[i], out var queue) && queue.TryDequeue(out var transaction))
                duplicates.Add(new TransactionBatchDuplicateOutput(i, transaction.Id, transaction.Description));
        }

        return new TransactionBatchDuplicatesOutput(duplicates);
    }

    /// <summary>What each item is compared by, in the batch order; a batch with incomplete items is refused as a whole.</summary>
    private static List<Key> ToKeys(IReadOnlyList<CheckTransactionBatchItemInput?> items)
    {
        var keys = new List<Key>(items.Count);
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
            if (item.Date is null || item.Date == default(DateTime))
                messages.Add("A data da transação é obrigatória.");
            if (item.Value is null)
                messages.Add("O valor da transação é obrigatório.");

            if (messages.Count > 0)
                errors[TransactionBatch.ItemKey(i)] = [.. messages];
            else
                // The calendar day, whatever the time and the kind of the date.
                keys.Add(new Key(item.AccountId!.Value, DateOnly.FromDateTime(item.Date!.Value), item.Value!.Value));
        }

        if (errors.Count > 0)
            throw new BatchValidationException(errors);

        return keys;
    }

    private record struct Key(Guid AccountId, DateOnly Day, decimal Value);
}
