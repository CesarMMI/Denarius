namespace Denarius.Infrastructure.Repositories;

/// <summary>
/// The order of the row locks taken to delete an entity whose transactions may move to another one, the destination. Each
/// repository gives its own SQL, because EF Core has no row locks in LINQ and the name of a table cannot be a parameter.
/// </summary>
internal static class DeletionLock
{
    /// <param name="id">The entity to delete.</param>
    /// <param name="destinationId">The entity that receives the transactions, when they move.</param>
    /// <param name="lockDeleted">Keeps everyone else from using or deleting the row: <c>FOR UPDATE</c>.</param>
    /// <param name="lockDestination">
    /// Keeps the row from being deleted, and not from being used: <c>FOR KEY SHARE</c>, the lock the foreign key itself takes.
    /// </param>
    public static async Task TakeAsync(Guid id, Guid? destinationId, Func<Guid, Task> lockDeleted, Func<Guid, Task> lockDestination)
    {
        // Two requests that cross (A into B and B into A) lock the rows in the same order, the one of the ids, so that neither
        // waits for the other forever.
        if (destinationId is { } before && before.CompareTo(id) < 0)
        {
            await lockDestination(before);
            await lockDeleted(id);
            return;
        }

        await lockDeleted(id);
        if (destinationId is { } after)
            await lockDestination(after);
    }
}
