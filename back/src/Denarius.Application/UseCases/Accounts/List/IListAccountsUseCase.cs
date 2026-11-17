using Denarius.Application.IO;
using Denarius.Application.IO.Accounts;

namespace Denarius.Application.UseCases.Accounts.List;

public interface IListAccountsUseCase : IUseCase<ListAccountsInput, Task<PagedOutput<AccountOutput>>>
{
}
