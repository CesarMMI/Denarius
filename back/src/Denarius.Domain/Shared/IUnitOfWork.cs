namespace Denarius.Domain.Shared;

public interface IUnitOfWork
{
    Task SaveChangesAsync();

    /// <summary>Runs <paramref name="work"/> in a database transaction and commits it at the end; an exception undoes everything.</summary>
    Task ExecuteInTransactionAsync(Func<Task> work);
}
