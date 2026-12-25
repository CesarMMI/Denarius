using Denarius.Domain.Imports;

namespace Denarius.Application.Imports.Layouts.List;

internal class ListImportLayoutsUseCase(IImportLayoutRepository layoutRepository) : IListImportLayoutsUseCase
{
    public async Task<ListImportLayoutsOutput> Execute(ListImportLayoutsInput input)
    {
        var layouts = await layoutRepository.ListAsync(input.ToPage());

        return new ListImportLayoutsOutput(layouts.Items.Select(layout => new ListImportLayoutsItemOutput(layout)).ToList(), layouts.Total);
    }
}
