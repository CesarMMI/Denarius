using Denarius.Application.Shared;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Transactions.Delete;

internal class DeleteTransactionUseCase(ITransactionRepository transactionRepository, IUnitOfWork unitOfWork) : IDeleteTransactionUseCase
{
    public async Task Execute(Guid input)
    {
        var transaction = await transactionRepository.GetByIdAsync(input)
            ?? throw new NotFoundException("Transação não encontrada.");

        await transactionRepository.DeleteAsync(transaction);
        await unitOfWork.SaveChangesAsync();
    }
}
