using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;

namespace Denarius.Application.Accounts.Create;

internal class CreateAccountUseCase(IAccountRepository accountRepository, IUnitOfWork unitOfWork) : ICreateAccountUseCase
{
    public async Task<CreateAccountOutput> Execute(CreateAccountInput input)
    {
        var account = new Account(new Name(input.Name), new Color(input.Color));

        await accountRepository.AddAsync(account);
        await unitOfWork.SaveChangesAsync();

        return new CreateAccountOutput(account);
    }
}
