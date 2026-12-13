using Denarius.Application.Exceptions;
using Denarius.Application.IO.Imports;
using Denarius.Domain.Imports;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Imports.Layouts.Create;

internal class CreateImportLayoutUseCase(IImportLayoutRepository layoutRepository, ICategoryRepository categoryRepository, IAccountRepository accountRepository, IUnitOfWork unitOfWork) : ICreateImportLayoutUseCase
{
    public async Task<ImportLayoutOutput> Execute(ImportLayoutInput input)
    {
        await ImportLayoutDefaults.EnsureExistAsync(input, categoryRepository, accountRepository);

        // Each format is a subclass of the layout; delimited text is the only one so far.
        var layout = input.Reading.ToDomain() switch
        {
            DelimitedTextReading reading => new DelimitedTextImportLayout(input.Name, input.DefaultCategoryId, input.DefaultAccountId, reading),
            _ => throw new ArgumentOutOfRangeException(nameof(input), "Unknown import format.")
        };

        await layoutRepository.AddAsync(layout);
        await unitOfWork.SaveChangesAsync();

        return new ImportLayoutOutput(layout);
    }
}
