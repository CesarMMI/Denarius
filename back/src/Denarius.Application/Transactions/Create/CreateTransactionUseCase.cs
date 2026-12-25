using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Transactions.Create;

internal class CreateTransactionUseCase(ITransactionRepository transactionRepository, ICategoryRepository categoryRepository, IAccountRepository accountRepository, IUnitOfWork unitOfWork) : ICreateTransactionUseCase
{
    public async Task<CreateTransactionOutput> Execute(CreateTransactionInput input)
    {
        await TransactionReferences.EnsureExistAsync(input.CategoryId, input.AccountId, categoryRepository, accountRepository);

        var value = new Money(input.Value);
        var transaction = new Transaction(new Description(input.Description), input.Date.ToDay(), value, input.CategoryId, input.AccountId);

        await transactionRepository.AddAsync(transaction);
        await unitOfWork.SaveChangesAsync();

        return new CreateTransactionOutput(transaction);
    }
}
