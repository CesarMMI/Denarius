using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;

namespace Denarius.Application.Imports.Layouts;

internal static class ImportLayoutDefaults
{
    /// <summary>The default category and account are optional but, when sent, must exist.</summary>
    public static async Task EnsureExistAsync(ImportLayoutInput input, ICategoryRepository categoryRepository, IAccountRepository accountRepository)
    {
        if (input.DefaultCategoryId is { } categoryId)
            await categoryRepository.EnsureExistsAsync(categoryId);

        if (input.DefaultAccountId is { } accountId)
            await accountRepository.EnsureExistsAsync(accountId);
    }
}
