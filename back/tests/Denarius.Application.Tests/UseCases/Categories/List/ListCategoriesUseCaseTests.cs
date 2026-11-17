using Denarius.Application.IO;
using Denarius.Application.IO.Categories;
using Denarius.Application.UseCases.Categories.List;
using Denarius.Domain.Entities;
using Denarius.Domain.Repositories;
using Denarius.Domain.ValueObjects;
using NSubstitute;

namespace Denarius.Application.Tests.UseCases.Categories.List;

/// <summary>
/// The use case only turns the input into a query and the repository result into the output. Since 2026-11-16 the usage,
/// the filters and the order are computed in the database, and their tests are in CategoryRepositoryTests.
/// </summary>
public class ListCategoriesUseCaseTests
{
    private readonly ICategoryRepository _categoryRepository = Substitute.For<ICategoryRepository>();
    private readonly IListCategoriesUseCase _useCase;
    private CategoryListQuery? _query;
    private Page? _page;

    public ListCategoriesUseCaseTests()
    {
        _categoryRepository.ListWithUsageAsync(Arg.Do<CategoryListQuery>(q => _query = q), Arg.Do<Page>(p => _page = p))
            .Returns(new PagedResult<CategoryUsage>([], 0));
        _useCase = new ListCategoriesUseCase(_categoryRepository);
    }

    [Fact]
    public async Task Execute_ReturnsTheCategoriesInTheRepositoryOrderWithTheirUsage()
    {
        var lazer = new Category("Lazer", new Color("#FF0000"));
        var mercado = new Category("Mercado", new Color("#00FF00"));
        _categoryRepository.ListWithUsageAsync(Arg.Any<CategoryListQuery>(), Arg.Any<Page>()).Returns(new PagedResult<CategoryUsage>(
        [
            new CategoryUsage(mercado, 2, -30m, true),
            new CategoryUsage(lazer, 0, 0m, false)
        ], 2));

        var output = await _useCase.Execute(new ListCategoriesInput(null, null, null));

        Assert.Equal([mercado.Id, lazer.Id], output.Items.Select(o => o.Id));
        var first = output.Items[0];
        Assert.Equal("Mercado", first.Name);
        Assert.Equal("#00FF00", first.Color);
        Assert.Equal(2, first.TransactionCount);
        Assert.Equal(-30m, first.Balance);
        Assert.Equal(2, output.Total);
    }

    [Fact]
    public async Task Execute_CanDeleteOnlyCategoriesWithoutTransactionsInAnyMonth()
    {
        var lazer = new Category("Lazer", new Color("#FF0000"));
        var mercado = new Category("Mercado", new Color("#00FF00"));
        _categoryRepository.ListWithUsageAsync(Arg.Any<CategoryListQuery>(), Arg.Any<Page>()).Returns(new PagedResult<CategoryUsage>(
        [
            new CategoryUsage(lazer, 0, 0m, true),
            new CategoryUsage(mercado, 0, 0m, false)
        ], 2));

        var output = await _useCase.Execute(new ListCategoriesInput(null, null, new DateTime(2026, 8, 28)));

        Assert.False(output.Items.Single(o => o.Name == "Lazer").CanDelete);
        Assert.True(output.Items.Single(o => o.Name == "Mercado").CanDelete);
    }

    [Fact]
    public async Task Execute_RepositoryReturnsNoMatches_ReturnsEmpty()
    {
        var output = await _useCase.Execute(new ListCategoriesInput("Inexistente", null, null));

        Assert.Empty(output.Items);
        Assert.Equal(0, output.Total);
    }

    [Fact]
    public async Task Execute_NoFilters_AsksForEveryCategoryByNameAscendingInAnyMonth()
    {
        await _useCase.Execute(new ListCategoriesInput(null, null, null));

        Assert.Equal(new CategoryListQuery
        {
            Name = null,
            From = null,
            To = null,
            WithTransaction = null,
            SortBy = CategorySortField.Name,
            Ascending = true
        }, _query);
    }

    [Fact]
    public async Task Execute_WithNameFilter_PassesFilterToRepository()
    {
        await _useCase.Execute(new ListCategoriesInput("Laz", null, null));

        Assert.Equal("Laz", _query?.Name);
    }

    [Fact]
    public async Task Execute_WithNameFilterSurroundedBySpaces_PassesTrimmedFilterToRepository()
    {
        await _useCase.Execute(new ListCategoriesInput("  Laz  ", null, null));

        Assert.Equal("Laz", _query?.Name);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Execute_WithBlankName_DoesNotSearch(string name)
    {
        await _useCase.Execute(new ListCategoriesInput(name, null, null));

        Assert.Null(_query?.Name);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Execute_WithTransaction_AsksForIt(bool withTransaction)
    {
        await _useCase.Execute(new ListCategoriesInput(null, withTransaction, null));

        Assert.Equal(withTransaction, _query?.WithTransaction);
    }

    [Theory]
    [InlineData(DateTimeKind.Unspecified)]
    [InlineData(DateTimeKind.Utc)]
    [InlineData(DateTimeKind.Local)]
    public async Task Execute_WithDateRef_AsksForItsWholeMonthInUtc(DateTimeKind kind)
    {
        await _useCase.Execute(new ListCategoriesInput(null, null, DateTime.SpecifyKind(new DateTime(2026, 8, 28, 15, 0, 0), kind)));

        Assert.Equal(new DateTime(2026, 8, 1, 0, 0, 0, DateTimeKind.Utc), _query?.From);
        Assert.Equal(new DateTime(2026, 9, 1, 0, 0, 0, DateTimeKind.Utc), _query?.To);
        Assert.Equal(DateTimeKind.Utc, _query?.From?.Kind);
    }

    [Theory]
    [InlineData(CategoryOrderField.Name, CategorySortField.Name, true)]
    [InlineData(CategoryOrderField.TransactionCount, CategorySortField.TransactionCount, false)]
    [InlineData(CategoryOrderField.Balance, CategorySortField.Balance, true)]
    public async Task Execute_WithOrder_AsksForIt(CategoryOrderField orderBy, CategorySortField expected, bool ascending)
    {
        await _useCase.Execute(new ListCategoriesInput(null, null, null, orderBy, ascending));

        Assert.Equal(expected, _query?.SortBy);
        Assert.Equal(ascending, _query?.Ascending);
    }

    [Fact]
    public async Task Execute_WithoutPage_AsksForTheFirstPageWithTheDefaultSize()
    {
        await _useCase.Execute(new ListCategoriesInput(null, null, null));

        Assert.Equal(new Page(1, 10), _page);
    }

    [Fact]
    public async Task Execute_WithPage_AsksForThatPageAndReturnsTheTotal()
    {
        var lazer = new Category("Lazer", new Color("#FF0000"));
        _categoryRepository.ListWithUsageAsync(Arg.Do<CategoryListQuery>(q => _query = q), Arg.Do<Page>(p => _page = p))
            .Returns(new PagedResult<CategoryUsage>([new CategoryUsage(lazer, 1, 1m, true)], 33));

        var output = await _useCase.Execute(new ListCategoriesInput(null, null, null, page: new PageInput(4, 10)));

        Assert.Equal(new Page(4, 10), _page);
        Assert.Equal(lazer.Id, Assert.Single(output.Items).Id);
        Assert.Equal(33, output.Total);
    }
}
