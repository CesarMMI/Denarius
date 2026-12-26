using Denarius.Application.Transactions;
using Denarius.Application.Transactions.List;
using Denarius.Application.Shared;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using NSubstitute;

namespace Denarius.Application.Tests.Transactions.List;

public class ListTransactionsUseCaseTests
{
    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly IListTransactionsUseCase _useCase;
    private TransactionListQuery? _query;
    private Page? _page;

    public ListTransactionsUseCaseTests()
    {
        _transactionRepository.ListAsync(Arg.Do<TransactionListQuery>(query => _query = query), Arg.Do<Page>(page => _page = page))
            .Returns(new PagedResult<Transaction>([], 0));
        _useCase = new ListTransactionsUseCase(_transactionRepository);
    }

    [Fact]
    public async Task Execute_TransactionsExist_ReturnsThemMappedToOutputInTheOrderTheRepositoryGivesThem()
    {
        var transactions = new List<Transaction>
        {
            new(new Description("Compras"), new DateOnly(2026, 9, 15), new Money(150.75m), Guid.NewGuid(), Guid.NewGuid()),
            new(new Description("Farmácia"), new DateOnly(2026, 9, 15), new Money(42.5m), Guid.NewGuid(), Guid.NewGuid())
        };

        _transactionRepository.ListAsync(Arg.Any<TransactionListQuery>(), Arg.Any<Page>()).Returns(new PagedResult<Transaction>(transactions, 2));

        var output = await _useCase.Execute(new ListTransactionsInput());

        Assert.Equal(["Compras", "Farmácia"], output.Items.Select(o => o.Description));
        Assert.Equal([150.75m, 42.5m], output.Items.Select(o => o.Value));
        await _transactionRepository.Received(1).ListAsync(Arg.Any<TransactionListQuery>(), Arg.Any<Page>());
    }

    [Fact]
    public async Task Execute_NoTransactions_ReturnsEmpty()
    {
        var output = await _useCase.Execute(new ListTransactionsInput());

        Assert.Empty(output.Items);
        Assert.Equal(0, output.Total);
    }

    [Fact]
    public async Task Execute_WithoutPage_AsksForTheFirstPageWithTheDefaultSize()
    {
        await _useCase.Execute(new ListTransactionsInput());

        Assert.Equal(new Page(1, 10), _page);
    }

    [Fact]
    public async Task Execute_WithPage_AsksForThatPage()
    {
        await _useCase.Execute(new ListTransactionsInput { Page = 3, PageSize = 25 });

        Assert.Equal(new Page(3, 25), _page);
    }

    [Fact]
    public async Task Execute_ReturnsTheTotalTheRepositoryGives()
    {
        var transaction = new Transaction(new Description("Compras"), new DateOnly(2026, 9, 15), new Money(-1m), Guid.NewGuid(), Guid.NewGuid());
        _transactionRepository.ListAsync(Arg.Any<TransactionListQuery>(), Arg.Any<Page>()).Returns(new PagedResult<Transaction>([transaction], 41));

        var output = await _useCase.Execute(new ListTransactionsInput { Page = 5, PageSize = 10 });

        Assert.Equal(transaction.Id, Assert.Single(output.Items).Id);
        Assert.Equal(41, output.Total);
    }

    [Fact]
    public async Task Execute_NoFilters_AsksForEverythingOrderedByDateDescending()
    {
        await _useCase.Execute(new ListTransactionsInput());

        Assert.Equal(new TransactionListQuery
        {
            Description = null,
            From = null,
            To = null,
            Type = TransactionKind.All,
            CategoryId = null,
            SortBy = TransactionSortField.Date,
            Ascending = false
        }, _query);
    }

    [Fact]
    public async Task Execute_WithDescription_PassesItTrimmed()
    {
        await _useCase.Execute(new ListTransactionsInput { Description = " MERCADO " });

        Assert.Equal("MERCADO", _query?.Description);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Execute_WithBlankDescription_DoesNotSearch(string description)
    {
        await _useCase.Execute(new ListTransactionsInput { Description = description });

        Assert.Null(_query?.Description);
    }

    [Theory]
    [InlineData(DateTimeKind.Unspecified)]
    [InlineData(DateTimeKind.Utc)]
    [InlineData(DateTimeKind.Local)]
    public async Task Execute_WithDateRef_AsksForTheWholeMonth(DateTimeKind kind)
    {
        var dateRef = DateTime.SpecifyKind(new DateTime(2026, 8, 15, 13, 45, 0), kind);

        await _useCase.Execute(new ListTransactionsInput { DateRef = dateRef });

        Assert.Equal(new DateOnly(2026, 8, 1), _query?.From);
        Assert.Equal(new DateOnly(2026, 8, 31), _query?.To);
    }

    [Fact]
    public async Task Execute_WithDateRefInDecember_AsksForTheMonthUpToItsLastDay()
    {
        await _useCase.Execute(new ListTransactionsInput { DateRef = new DateTime(2026, 12, 31, 23, 59, 59) });

        Assert.Equal(new DateOnly(2026, 12, 1), _query?.From);
        Assert.Equal(new DateOnly(2026, 12, 31), _query?.To);
    }

    [Fact]
    public async Task Execute_WithDateRefInTheLastMonthOfTheCalendar_AsksForTheWholeMonth()
    {
        await _useCase.Execute(new ListTransactionsInput { DateRef = new DateTime(9999, 12, 15) });

        Assert.Equal(new DateOnly(9999, 12, 1), _query?.From);
        Assert.Equal(new DateOnly(9999, 12, 31), _query?.To);
    }

    [Theory]
    [InlineData(TransactionType.All, TransactionKind.All)]
    [InlineData(TransactionType.In, TransactionKind.In)]
    [InlineData(TransactionType.Out, TransactionKind.Out)]
    public async Task Execute_WithType_AsksForThatType(TransactionType type, TransactionKind expected)
    {
        await _useCase.Execute(new ListTransactionsInput { Type = type });

        Assert.Equal(expected, _query?.Type);
    }

    [Fact]
    public async Task Execute_WithCategoryId_AsksForThatCategory()
    {
        var categoryId = Guid.NewGuid();

        await _useCase.Execute(new ListTransactionsInput { CategoryId = categoryId });

        Assert.Equal(categoryId, _query?.CategoryId);
    }

    [Theory]
    [InlineData(TransactionOrderField.Date, TransactionSortField.Date, true)]
    [InlineData(TransactionOrderField.Date, TransactionSortField.Date, false)]
    [InlineData(TransactionOrderField.Description, TransactionSortField.Description, true)]
    [InlineData(TransactionOrderField.Description, TransactionSortField.Description, false)]
    [InlineData(TransactionOrderField.Value, TransactionSortField.Value, true)]
    [InlineData(TransactionOrderField.Value, TransactionSortField.Value, false)]
    [InlineData(TransactionOrderField.CategoryName, TransactionSortField.CategoryName, true)]
    [InlineData(TransactionOrderField.CategoryName, TransactionSortField.CategoryName, false)]
    [InlineData(TransactionOrderField.AccountName, TransactionSortField.AccountName, true)]
    [InlineData(TransactionOrderField.AccountName, TransactionSortField.AccountName, false)]
    public async Task Execute_WithOrderBy_AsksForThatFieldAndDirection(TransactionOrderField orderBy, TransactionSortField expected, bool ascending)
    {
        await _useCase.Execute(new ListTransactionsInput { OrderBy = orderBy, Asc = ascending });

        Assert.Equal(expected, _query?.SortBy);
        Assert.Equal(ascending, _query?.Ascending);
    }

    [Fact]
    public async Task Execute_WithAccountId_AsksForThatAccount()
    {
        var accountId = Guid.NewGuid();

        await _useCase.Execute(new ListTransactionsInput { AccountId = accountId });

        Assert.Equal(accountId, _query?.AccountId);
    }

    [Fact]
    public async Task Execute_WithoutAccountId_DoesNotFilterByAccount()
    {
        await _useCase.Execute(new ListTransactionsInput());

        Assert.Null(_query?.AccountId);
    }

    [Theory]
    [InlineData("a\0b")]
    [InlineData(" \0 ")]
    public async Task Execute_WithDescriptionWithTheNullCharacter_IsRefusedWithoutSearching(string text)
    {
        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new ListTransactionsInput { Description = text }));

        Assert.Equal("O texto da busca tem um caractere inválido.", exception.Message);
        await _transactionRepository.DidNotReceive().ListAsync(Arg.Any<TransactionListQuery>(), Arg.Any<Page>());
    }
}
