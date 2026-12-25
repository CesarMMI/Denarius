namespace Denarius.Domain.Shared;

public interface IUnitOfWork
{
    Task SaveChangesAsync();
}
