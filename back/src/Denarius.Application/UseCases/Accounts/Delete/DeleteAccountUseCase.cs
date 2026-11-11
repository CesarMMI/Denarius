using Denarius.Application.Exceptions;
using Denarius.Domain.Exceptions;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Accounts.Delete;

internal class DeleteAccountUseCase(IAccountRepository accountRepository, ITransactionRepository transactionRepository, IUnitOfWork unitOfWork) : IDeleteAccountUseCase
{
    public async Task Execute(Guid input)
    {
        var account = await accountRepository.GetByIdAsync(input)
            ?? throw new NotFoundException("Conta não encontrada.");

        if (await transactionRepository.ExistsByAccountIdAsync(input))
            throw new DomainException("Não é possível excluir uma conta que possui transações associadas.");

        await accountRepository.DeleteAsync(account);
        await unitOfWork.SaveChangesAsync();
    }
}
