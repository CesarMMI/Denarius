using Denarius.Application.Exceptions;
using Denarius.Application.IO.Accounts;
using Denarius.Domain.Repositories;
using Denarius.Domain.ValueObjects;

namespace Denarius.Application.UseCases.Accounts.Update;

/// <summary>Changes the name and the color; the balances in the output are left at zero, as only the list sums them.</summary>
internal class UpdateAccountUseCase(IAccountRepository accountRepository, IUnitOfWork unitOfWork) : IUpdateAccountUseCase
{
    public async Task<AccountOutput> Execute((Guid Id, UpdateAccountInput Input) input)
    {
        var account = await accountRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Conta não encontrada.");

        account.Update(input.Input.Name, new Color(input.Input.Color));

        await accountRepository.UpdateAsync(account);
        await unitOfWork.SaveChangesAsync();

        return new AccountOutput(account);
    }
}
