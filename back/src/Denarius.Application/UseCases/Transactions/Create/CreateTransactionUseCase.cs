using Denarius.Application.Exceptions;
using Denarius.Application.IO.Transactions;
using Denarius.Domain.Entities;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Transactions.Create;

internal class CreateTransactionUseCase(ITransactionRepository transactionRepository, ICategoryRepository categoryRepository, IAccountRepository accountRepository, IUnitOfWork unitOfWork) : ICreateTransactionUseCase
{
    public async Task<TransactionOutput> Execute(CreateTransactionInput input)
    {
        _ = await categoryRepository.GetByIdAsync(input.CategoryId)
            ?? throw new NotFoundException("Categoria não encontrada.");

        await EnsureAccountExistsAsync(input.AccountId);

        var transaction = new Transaction(input.Description, input.Date.DateTime, input.Value, input.CategoryId, input.AccountId);

        await transactionRepository.AddAsync(transaction);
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
