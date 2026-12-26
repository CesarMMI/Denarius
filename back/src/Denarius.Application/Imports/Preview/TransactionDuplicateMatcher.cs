using Denarius.Domain.Transactions;

namespace Denarius.Application.Imports.Preview;

/// <summary>What a transaction is compared by to find a duplicate: account, calendar day and value.</summary>
internal readonly record struct TransactionDuplicateKey(Guid AccountId, DateOnly Day, decimal Value);

/// <summary>The key at <paramref name="Index"/> (from 0) coincides with the registered transaction <paramref name="TransactionId"/>.</summary>
internal readonly record struct TransactionDuplicateMatch(int Index, Guid TransactionId, string Description);

/// <summary>The rule for finding the registered transaction that a new one may duplicate.</summary>
internal class TransactionDuplicateMatcher(ITransactionRepository transactionRepository)
{
    /// <summary>
    /// Pairs each key, in order, with a registered transaction of the same key. A registered transaction pairs with one key at most:
    /// the keys take them in order, the one registered first going first. <see cref="TransactionDuplicateMatch.Index"/> is the position of the key.
    /// With no keys, the database is not asked.
    /// </summary>
    public async Task<IReadOnlyList<TransactionDuplicateMatch>> MatchAsync(IReadOnlyList<TransactionDuplicateKey> keys)
    {
        if (keys.Count is 0)
            return [];

        var registered = await transactionRepository.ListForDuplicateCheckAsync(
            keys.Select(k => k.AccountId).Distinct().ToList(),
            keys.Min(k => k.Day),
            keys.Max(k => k.Day),
            keys.Select(k => k.Value).Distinct().ToList());

        var queues = registered
            .GroupBy(t => new TransactionDuplicateKey(t.AccountId, t.Date, t.Value.Amount))
            .ToDictionary(g => g.Key, g => new Queue<Transaction>(g));

        var duplicates = new List<TransactionDuplicateMatch>();
        for (var i = 0; i < keys.Count; i++)
        {
            if (queues.TryGetValue(keys[i], out var queue) && queue.TryDequeue(out var transaction))
                duplicates.Add(new TransactionDuplicateMatch(i, transaction.Id, transaction.Description.Value));
        }

        return duplicates;
    }
}
