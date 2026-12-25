using Denarius.Application.Shared;
using Denarius.Domain.Imports;

namespace Denarius.Application.Imports.Layouts.List;

internal class ListImportLayoutsUseCase(IImportLayoutRepository layoutRepository) : IListImportLayoutsUseCase
{
    public async Task<PagedOutput<ImportLayoutOutput>> Execute(PageInput input)
    {
        var layouts = await layoutRepository.ListAsync(input.ToPage());

        return PagedOutput<ImportLayoutOutput>.From(layouts, layout => new ImportLayoutOutput(layout));
    }
}
