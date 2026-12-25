using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;

namespace Denarius.Application.Imports.Layouts.Create;

internal class CreateImportLayoutUseCase(IImportLayoutRepository layoutRepository, ICategoryRepository categoryRepository, IAccountRepository accountRepository, IUnitOfWork unitOfWork) : ICreateImportLayoutUseCase
{
    public async Task<CreateImportLayoutOutput> Execute(CreateImportLayoutInput input)
    {
        await ImportLayoutDefaults.EnsureExistAsync(input.DefaultCategoryId, input.DefaultAccountId, categoryRepository, accountRepository);

        // Each format is a subclass of the layout; delimited text is the only one so far.
        var layout = input.Reading.ToDomain() switch
        {
            DelimitedTextReading reading => new DelimitedTextImportLayout(new Name(input.Name), input.DefaultCategoryId, input.DefaultAccountId, reading),
            _ => throw new ArgumentOutOfRangeException(nameof(input), "Unknown import format.")
        };

        await layoutRepository.AddAsync(layout);
        await unitOfWork.SaveChangesAsync();

        return new CreateImportLayoutOutput(layout);
    }
}
