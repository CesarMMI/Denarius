using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;

namespace Denarius.Application.Accounts.Update;

internal class UpdateAccountUseCase(IAccountRepository accountRepository, IUnitOfWork unitOfWork) : IUpdateAccountUseCase
{
    public async Task<UpdateAccountOutput> Execute(UpdateAccountInput input)
    {
        var account = await accountRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Conta não encontrada.");

        account.Update(new Name(input.Name), new Color(input.Color));

        await accountRepository.UpdateAsync(account);
        await unitOfWork.SaveChangesAsync();

        return new UpdateAccountOutput(account);
    }
}
