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

        await TransactionReferences.EnsureExistAsync(input.Input.CategoryId, input.Input.AccountId, categoryRepository, accountRepository);

        transaction.Update(input.Input.Description, input.Input.Date.DateTime, new Money(input.Input.Value), input.Input.CategoryId, input.Input.AccountId);

        await transactionRepository.UpdateAsync(transaction);
        await unitOfWork.SaveChangesAsync();

        return new TransactionOutput(transaction);
    }
}
