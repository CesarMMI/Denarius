namespace Denarius.Application.Shared;

public interface IUseCase<T, U>
{
    U Execute(T input);
}