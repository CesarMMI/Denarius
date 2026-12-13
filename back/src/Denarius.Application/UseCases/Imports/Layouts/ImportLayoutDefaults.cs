using Denarius.Application.Exceptions;
using Denarius.Application.IO.Imports;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Imports.Layouts;

internal static class ImportLayoutDefaults
{
    /// <summary>The default category and account are optional but, when sent, must exist.</summary>
    public static async Task EnsureExistAsync(ImportLayoutInput input, ICategoryRepository categoryRepository, IAccountRepository accountRepository)
    {
        if (input.DefaultCategoryId is { } categoryId)
            _ = await categoryRepository.GetByIdAsync(categoryId) ?? throw new NotFoundException("Categoria não encontrada.");

        if (input.DefaultAccountId is { } accountId)
            _ = await accountRepository.GetByIdAsync(accountId) ?? throw new NotFoundException("Conta não encontrada.");
    }
}
