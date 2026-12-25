using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;

namespace Denarius.Application.Imports.Layouts.Update;

/// <summary>Replaces the name, the defaults and the whole reading. The format stays the one the layout was created with.</summary>
internal class UpdateImportLayoutUseCase(IImportLayoutRepository layoutRepository, ICategoryRepository categoryRepository, IAccountRepository accountRepository, IUnitOfWork unitOfWork) : IUpdateImportLayoutUseCase
{
    public async Task<ImportLayoutOutput> Execute((Guid Id, ImportLayoutInput Input) input)
    {
        var layout = await layoutRepository.GetByIdAsync(input.Id)
            ?? throw new NotFoundException("Layout de importação não encontrado.");

        await ImportLayoutDefaults.EnsureExistAsync(input.Input, categoryRepository, accountRepository);

        // The reading is checked before the name, as in the creation.
        var reading = input.Input.Reading.ToDomain();
        layout.Update(new Name(input.Input.Name), input.Input.DefaultCategoryId, input.Input.DefaultAccountId, reading);

        await layoutRepository.UpdateAsync(layout);
        await unitOfWork.SaveChangesAsync();

        return new ImportLayoutOutput(layout);
    }
}
