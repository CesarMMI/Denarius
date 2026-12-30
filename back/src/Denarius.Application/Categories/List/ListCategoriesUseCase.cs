using Denarius.Application.Shared;

namespace Denarius.Application.Categories.List;

internal class ListCategoriesUseCase(ICategoryQueries categoryQueries) : IListCategoriesUseCase
{
    public async Task<ListCategoriesOutput> Execute(ListCategoriesInput input)
    {
        // Only the year and the month of the date count.
        var month = input.DateRef is { } dateRef ? YearMonth.FromDate(dateRef) : (YearMonth?)null;

        var categories = await categoryQueries.ListWithUsageAsync(new CategoryListQuery
        {
            Name = input.Name.ToSearchText(),
            From = month?.FirstDay,
            To = month?.LastDay,
            WithTransaction = input.WithTransaction,
            SortBy = input.OrderBy,
            Ascending = input.Asc
        }, input.ToPage());

        // A category with transactions in any month cannot be deleted, whatever the month asked for.
        return new ListCategoriesOutput(categories.Items.Select(c => new ListCategoriesItemOutput(c.Category, c.TransactionCount, c.Balance, canDelete: !c.HasTransactions)).ToList(), categories.Total);
    }
}
