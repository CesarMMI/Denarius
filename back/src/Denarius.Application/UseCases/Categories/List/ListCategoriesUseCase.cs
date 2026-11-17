using Denarius.Application.IO;
using Denarius.Application.IO.Categories;
using Denarius.Domain.Repositories;

namespace Denarius.Application.UseCases.Categories.List;

internal class ListCategoriesUseCase(ICategoryRepository categoryRepository) : IListCategoriesUseCase
{
    public async Task<PagedOutput<CategoryOutput>> Execute(ListCategoriesInput input)
    {
        // Only the year and the month of the date count, whatever its kind.
        var monthStart = input.DateRef is { } dateRef ? new DateTime(dateRef.Year, dateRef.Month, 1, 0, 0, 0, DateTimeKind.Utc) : (DateTime?)null;
        var name = input.Name?.Trim();

        var categories = await categoryRepository.ListWithUsageAsync(new CategoryListQuery
        {
            Name = string.IsNullOrEmpty(name) ? null : name,
            From = monthStart,
            To = monthStart?.AddMonths(1),
            WithTransaction = input.WithTransaction,
            SortBy = input.OrderBy switch
            {
                CategoryOrderField.TransactionCount => CategorySortField.TransactionCount,
                CategoryOrderField.Balance => CategorySortField.Balance,
                _ => CategorySortField.Name
            },
            Ascending = input.Ascending
        }, input.Page.ToPage());

        // A category with transactions in any month cannot be deleted, whatever the month asked for.
        return PagedOutput<CategoryOutput>.From(categories, c => new CategoryOutput(c.Category, c.TransactionCount, c.Balance, canDelete: !c.HasTransactions));
    }
}
