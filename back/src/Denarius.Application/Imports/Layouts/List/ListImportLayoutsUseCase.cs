namespace Denarius.Application.Imports.Layouts.List;

internal class ListImportLayoutsUseCase(IImportLayoutQueries layoutQueries) : IListImportLayoutsUseCase
{
    public async Task<ListImportLayoutsOutput> Execute(ListImportLayoutsInput input)
    {
        var layouts = await layoutQueries.ListAsync(input.ToPage());

        return new ListImportLayoutsOutput(layouts.Items.Select(layout => new ListImportLayoutsItemOutput(layout)).ToList(), layouts.Total);
    }
}
