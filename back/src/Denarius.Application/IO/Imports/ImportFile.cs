using Denarius.Application.IO.Transactions;

namespace Denarius.Application.IO.Imports;

/// <summary>The limits of a file to read: the lines are limited like a batch of transactions.</summary>
public static class ImportFile
{
    public const int MaxBytes = 5 * 1024 * 1024;
    public const int MaxLines = TransactionBatch.MaxItems;
}
