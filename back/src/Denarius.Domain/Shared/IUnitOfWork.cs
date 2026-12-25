namespace Denarius.Domain.Shared;

public interface IUnitOfWork
{
    void SaveChanges();
    Task SaveChangesAsync();
}
