using Denarius.Application.Shared;
using Denarius.Domain.Categories;

namespace Denarius.Application.Categories.List;

internal class ListCategoriesUseCase(ICategoryRepository categoryRepository) : IListCategoriesUseCase
{
    public async Task<ListCategoriesOutput> Execute(ListCategoriesInput input)
    {
        // Only the year and the month of the date count, whatever its kind.
        var month = input.DateRef is { } dateRef ? new YearMonth(dateRef.Year, dateRef.Month) : (YearMonth?)null;
        var name = input.Name?.Trim();

        var categories = await categoryRepository.ListWithUsageAsync(new CategoryListQuery
        {
            Name = string.IsNullOrEmpty(name) ? null : name,
            From = month?.FirstDay,
            To = month?.LastDay,
            WithTransaction = input.WithTransaction,
            SortBy = input.OrderBy switch
            {
                CategoryOrderField.TransactionCount => CategorySortField.TransactionCount,
                CategoryOrderField.Balance => CategorySortField.Balance,
                _ => CategorySortField.Name
            },
            Ascending = input.Asc
        }, input.ToPage());

        // A category with transactions in any month cannot be deleted, whatever the month asked for.
        return new ListCategoriesOutput(categories.Items.Select(c => new ListCategoriesItemOutput(c.Category, c.TransactionCount, c.Balance, canDelete: !c.HasTransactions)).ToList(), categories.Total);
    }
}
