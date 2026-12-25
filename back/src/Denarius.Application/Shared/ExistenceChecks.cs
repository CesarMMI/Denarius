using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;

namespace Denarius.Application.Shared;

internal static class ExistenceChecks
{
    public static async Task EnsureExistsAsync(this ICategoryRepository categoryRepository, Guid categoryId)
    {
        if (!await categoryRepository.ExistsAsync(categoryId))
            throw new NotFoundException("Categoria não encontrada.");
    }

    public static async Task EnsureExistsAsync(this IAccountRepository accountRepository, Guid accountId)
    {
        if (!await accountRepository.ExistsAsync(accountId))
            throw new NotFoundException("Conta não encontrada.");
    }
}
