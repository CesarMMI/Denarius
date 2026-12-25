using Denarius.Application.Transactions;

namespace Denarius.Application.Imports.Preview;

/// <summary>The limits of a file to read: the lines are limited like a batch of transactions.</summary>
public static class ImportFile
{
    public const int MaxMegabytes = 5;
    public const int MaxBytes = MaxMegabytes * 1024 * 1024;
    public const int MaxLines = TransactionBatch.MaxItems;
}
