namespace Denarius.Application.IO.Transactions;

/// <summary>The limits of a batch of transactions, registered or checked at once.</summary>
public static class TransactionBatch
{
    public const int MaxItems = 2000;

    /// <summary>The key of an item's errors: its position in the batch, from 0.</summary>
    public static string ItemKey(int index) => $"items[{index}]";

    /// <summary>The key of an id's errors when deleting: its position in the list, from 0.</summary>
    public static string IdKey(int index) => $"ids[{index}]";
}
