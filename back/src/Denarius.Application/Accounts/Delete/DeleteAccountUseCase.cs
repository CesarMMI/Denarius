using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Accounts.Delete;

internal class DeleteAccountUseCase(IAccountRepository accountRepository, ITransactionRepository transactionRepository, IUnitOfWork unitOfWork) : IDeleteAccountUseCase
{
    public async Task Execute(DeleteAccountInput input)
    {
        var account = await accountRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Conta não encontrada.");

        if (await transactionRepository.ExistsByAccountIdAsync(input.Id))
            throw new DomainException("Não é possível excluir uma conta que possui transações associadas.");

        await accountRepository.DeleteAsync(account);
        await unitOfWork.SaveChangesAsync();
    }
}
