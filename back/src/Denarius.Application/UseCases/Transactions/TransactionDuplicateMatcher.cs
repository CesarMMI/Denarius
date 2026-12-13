using Denarius.Application.IO.Transactions;
using Denarius.Domain.Entities;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Transactions;

/// <summary>What a transaction is compared by to find a duplicate: account, calendar day and value.</summary>
internal readonly record struct TransactionDuplicateKey(Guid AccountId, DateOnly Day, decimal Value);

/// <summary>The rule shared by the batch check and the reading of a file for finding the registered transaction a new one duplicates.</summary>
internal class TransactionDuplicateMatcher(ITransactionRepository transactionRepository)
{
    /// <summary>
    /// Pairs each key, in order, with a registered transaction of the same key. A registered transaction pairs with one key at most:
    /// the keys take them in order, the one registered first going first. <see cref="TransactionBatchDuplicateOutput.Index"/> is the position of the key.
    /// With no keys, the database is not asked.
    /// </summary>
    public async Task<IReadOnlyList<TransactionBatchDuplicateOutput>> MatchAsync(IReadOnlyList<TransactionDuplicateKey> keys)
    {
        if (keys.Count is 0)
            return [];

        var registered = await transactionRepository.ListForDuplicateCheckAsync(
            keys.Select(k => k.AccountId).Distinct().ToList(),
            keys.Min(k => k.Day),
            keys.Max(k => k.Day),
            keys.Select(k => k.Value).Distinct().ToList());

        var queues = registered
            .GroupBy(t => new TransactionDuplicateKey(t.AccountId, DateOnly.FromDateTime(t.Date), t.Value))
            .ToDictionary(g => g.Key, g => new Queue<Transaction>(g));

        var duplicates = new List<TransactionBatchDuplicateOutput>();
        for (var i = 0; i < keys.Count; i++)
        {
            if (queues.TryGetValue(keys[i], out var queue) && queue.TryDequeue(out var transaction))
                duplicates.Add(new TransactionBatchDuplicateOutput(i, transaction.Id, transaction.Description));
        }

        return duplicates;
    }
}
