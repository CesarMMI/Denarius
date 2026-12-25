using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Transactions.Update;

internal class UpdateTransactionUseCase(ITransactionRepository transactionRepository, ICategoryRepository categoryRepository, IAccountRepository accountRepository, IUnitOfWork unitOfWork) : IUpdateTransactionUseCase
{
    public async Task<UpdateTransactionOutput> Execute(UpdateTransactionInput input)
    {
        var transaction = await transactionRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Transação não encontrada.");

        await TransactionReferences.EnsureExistAsync(input.CategoryId, input.AccountId, categoryRepository, accountRepository);

        transaction.Update(input.Description, input.Date.DateTime, new Money(input.Value), input.CategoryId, input.AccountId);

        await transactionRepository.UpdateAsync(transaction);
        await unitOfWork.SaveChangesAsync();

        return new UpdateTransactionOutput(transaction);
    }
}
