using Denarius.Application.Shared;

namespace Denarius.Application.Accounts.Update;

public interface IUpdateAccountUseCase : IUseCase<UpdateAccountInput, Task<UpdateAccountOutput>>
{
}
