using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Transactions.Update;

internal class UpdateTransactionUseCase(ITransactionRepository transactionRepository, ICategoryRepository categoryRepository, IAccountRepository accountRepository, IUnitOfWork unitOfWork) : IUpdateTransactionUseCase
{
    public async Task<TransactionOutput> Execute((Guid Id, UpdateTransactionInput Input) input)
    {
        var transaction = await transactionRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Transação não encontrada.");

        _ = await categoryRepository.GetByIdAsync(input.Input.CategoryId)
            ?? throw new NotFoundException("Categoria não encontrada.");

        await EnsureAccountExistsAsync(input.Input.AccountId);

        transaction.Update(input.Input.Description, input.Input.Date.DateTime, new Money(input.Input.Value), input.Input.CategoryId, input.Input.AccountId);

        await transactionRepository.UpdateAsync(transaction);
        await unitOfWork.SaveChangesAsync();

        return new TransactionOutput(transaction);
    }

    private async Task EnsureAccountExistsAsync(Guid accountId)
    {
        // An empty id is left to the entity, which rejects it as missing (400) rather than not found (404).
        if (accountId != Guid.Empty)
            _ = await accountRepository.GetByIdAsync(accountId) ?? throw new NotFoundException("Conta não encontrada.");
    }
}
