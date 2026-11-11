using Denarius.Application.IO.Accounts;

namespace Denarius.Application.UseCases.Accounts.Update;

public interface IUpdateAccountUseCase : IUseCase<(Guid Id, UpdateAccountInput Input), Task<AccountOutput>>
{
}
