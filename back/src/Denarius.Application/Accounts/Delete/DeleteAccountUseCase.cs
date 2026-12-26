using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Accounts.Delete;

internal class DeleteAccountUseCase(IAccountRepository accountRepository, ITransactionRepository transactionRepository, IUnitOfWork unitOfWork) : IDeleteAccountUseCase
{
    public async Task Execute(DeleteAccountInput input)
    {
        ValidateChoice(input);

        await unitOfWork.ExecuteInTransactionAsync(() => DeleteAsync(input));
    }

    /// <summary>What can be refused without reading anything.</summary>
    private static void ValidateChoice(DeleteAccountInput input)
    {
        if (input.MoveTransactionsTo is not { } destinationId)
            return;

        if (input.DeleteTransactions)
            throw new AppException("Escolha só uma opção: excluir as transações ou movê-las.");

        if (destinationId == Guid.Empty)
            throw new AppException("A conta de destino é obrigatória.");

        if (destinationId == input.Id)
            throw new AppException("A conta de destino deve ser diferente da conta excluída.");
    }

    private async Task DeleteAsync(DeleteAccountInput input)
    {
        // Locks before looking, so that what is checked stays true until the end.
        await accountRepository.LockForDeletionAsync(input.Id, input.MoveTransactionsTo);

        var account = await accountRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Conta não encontrada.");

        if (input.MoveTransactionsTo is { } destinationId)
        {
            // Not a NotFoundException: for a deletion, "not found" only says that the account to delete does not exist.
            if (!await accountRepository.ExistsAsync(destinationId))
                throw new AppException("Conta de destino não encontrada.");

            await transactionRepository.MoveToAccountAsync(input.Id, destinationId);
        }
        else if (input.DeleteTransactions)
        {
            await transactionRepository.DeleteByAccountIdAsync(input.Id);
        }
        else if (await transactionRepository.ExistsByAccountIdAsync(input.Id))
        {
            throw new DomainException("Não é possível excluir uma conta que possui transações associadas.");
        }

        await accountRepository.DeleteAsync(account);
        await unitOfWork.SaveChangesAsync();
    }
}
