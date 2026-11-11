using Denarius.Application.IO.Accounts;

namespace Denarius.Application.UseCases.Accounts.Create;

public interface ICreateAccountUseCase : IUseCase<CreateAccountInput, Task<AccountOutput>>
{
}
