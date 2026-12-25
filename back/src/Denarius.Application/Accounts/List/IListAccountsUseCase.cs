using Denarius.Application.Shared;

namespace Denarius.Application.Accounts.List;

public interface IListAccountsUseCase : IUseCase<ListAccountsInput, Task<PagedOutput<AccountOutput>>>
{
}
