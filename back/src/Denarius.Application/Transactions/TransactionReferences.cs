using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;

namespace Denarius.Application.Transactions;

internal static class TransactionReferences
{
    /// <summary>
    /// The category and the account of a transaction must exist. An empty id is left to the entity, which rejects it as
    /// missing (400) rather than not found (404).
    /// </summary>
    public static async Task EnsureExistAsync(Guid categoryId, Guid accountId, ICategoryRepository categoryRepository, IAccountRepository accountRepository)
    {
        if (categoryId != Guid.Empty)
            await categoryRepository.EnsureExistsAsync(categoryId);

        if (accountId != Guid.Empty)
            await accountRepository.EnsureExistsAsync(accountId);
    }
}
