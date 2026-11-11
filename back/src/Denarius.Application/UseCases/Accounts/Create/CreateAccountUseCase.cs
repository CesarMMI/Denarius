using Denarius.Application.IO.Accounts;
using Denarius.Domain.Entities;
using Denarius.Domain.Repositories;
using Denarius.Domain.ValueObjects;

namespace Denarius.Application.UseCases.Accounts.Create;

internal class CreateAccountUseCase(IAccountRepository accountRepository, IUnitOfWork unitOfWork) : ICreateAccountUseCase
{
    public async Task<AccountOutput> Execute(CreateAccountInput input)
    {
        var account = new Account(input.Name, new Color(input.Color));

        await accountRepository.AddAsync(account);
        await unitOfWork.SaveChangesAsync();

        return new AccountOutput(account);
    }
}
