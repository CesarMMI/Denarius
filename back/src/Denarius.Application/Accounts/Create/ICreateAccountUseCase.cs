using Denarius.Application.Shared;

namespace Denarius.Application.Accounts.Create;

public interface ICreateAccountUseCase : IUseCase<CreateAccountInput, Task<CreateAccountOutput>>
{
}
