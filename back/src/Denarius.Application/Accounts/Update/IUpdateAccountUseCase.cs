using Denarius.Application.Shared;

namespace Denarius.Application.Accounts.Update;

public interface IUpdateAccountUseCase : IUseCase<(Guid Id, UpdateAccountInput Input), Task<AccountOutput>>
{
}
