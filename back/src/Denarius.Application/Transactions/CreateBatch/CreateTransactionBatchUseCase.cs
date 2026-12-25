using Denarius.Application.Shared;
using Denarius.Application.Transactions.Create;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Transactions.CreateBatch;

internal class CreateTransactionBatchUseCase(ITransactionRepository transactionRepository, ICategoryRepository categoryRepository, IAccountRepository accountRepository, IUnitOfWork unitOfWork, TimeProvider timeProvider) : ICreateTransactionBatchUseCase
{
    public async Task<CreateTransactionBatchOutput> Execute(CreateTransactionBatchInput input)
    {
        var items = input.Items;
        if (items is null || items.Count is 0 or > TransactionBatch.MaxItems)
            throw new AppException($"O lote deve ter de 1 a {TransactionBatch.MaxItems.ToMessage()} transações.");

        // The creation time breaks ties in the listing, and the database keeps it to the microsecond: one microsecond
        // apart, the items keep the batch order.
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var start = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond));

        var errors = new Dictionary<int, List<string>>();
        var transactions = new List<Transaction>(items.Count);

        for (var i = 0; i < items.Count; i++)
        {
            var item = items[i];
            if (item is null)
            {
                AddError(errors, i, "O item do lote é obrigatório.");
                continue;
            }

            try
            {
                var value = new Money(item.Value);
                transactions.Add(new Transaction(new Description(item.Description), item.Date.ToDay(), value, item.CategoryId, item.AccountId, start.AddTicks(i * TimeSpan.TicksPerMicrosecond)));
            }
            catch (DomainException exception)
            {
                AddError(errors, i, exception.Message);
            }
        }

        // An empty id is left to the entity, which reports it as missing rather than not found.
        var categories = await categoryRepository.GetExistingIdsAsync(DistinctIds(items, item => item.CategoryId));
        var accounts = await accountRepository.GetExistingIdsAsync(DistinctIds(items, item => item.AccountId));

        for (var i = 0; i < items.Count; i++)
        {
            if (items[i] is not { } item)
                continue;

            if (item.CategoryId != Guid.Empty && !categories.Contains(item.CategoryId))
                AddError(errors, i, "Categoria não encontrada.");

            if (item.AccountId != Guid.Empty && !accounts.Contains(item.AccountId))
                AddError(errors, i, "Conta não encontrada.");
        }

        if (errors.Count > 0)
            throw new BatchValidationException(errors.OrderBy(e => e.Key).ToDictionary(e => TransactionBatch.ItemKey(e.Key), e => e.Value.ToArray()));

        foreach (var transaction in transactions)
            await transactionRepository.AddAsync(transaction);

        await unitOfWork.SaveChangesAsync();

        return new CreateTransactionBatchOutput(transactions.Count);
    }

    private static List<Guid> DistinctIds(IEnumerable<CreateTransactionInput?> items, Func<CreateTransactionInput, Guid> id) =>
        items.OfType<CreateTransactionInput>().Select(id).Where(value => value != Guid.Empty).Distinct().ToList();

    private static void AddError(Dictionary<int, List<string>> errors, int index, string message)
    {
        if (!errors.TryGetValue(index, out var messages))
            errors[index] = messages = [];

        messages.Add(message);
    }
}
