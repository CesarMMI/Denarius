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

        var value = new Money(input.Value);
        transaction.Update(new Description(input.Description), input.Date.ToDay(), value, input.CategoryId, input.AccountId);

        await unitOfWork.SaveChangesAsync();

        return new UpdateTransactionOutput(transaction);
    }
}
