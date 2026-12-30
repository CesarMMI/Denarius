using Denarius.Application.Transactions;
using Denarius.Application.Transactions.List;
using Denarius.Application.Shared;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using NSubstitute;

namespace Denarius.Application.Tests.Transactions.List;

public class ListTransactionsUseCaseTests
{
    private readonly ITransactionQueries _transactionQueries = Substitute.For<ITransactionQueries>();
    private readonly IListTransactionsUseCase _useCase;
    private TransactionListQuery? _query;
    private Page? _page;

    public ListTransactionsUseCaseTests()
    {
        _transactionQueries.ListAsync(Arg.Do<TransactionListQuery>(query => _query = query), Arg.Do<Page>(page => _page = page))
            .Returns(new PagedResult<Transaction>([], 0));
        _useCase = new ListTransactionsUseCase(_transactionQueries);
    }

    [Fact]
    public async Task Execute_TransactionsExist_ReturnsThemMappedToOutputInTheOrderTheQueryGivesThem()
    {
        var transactions = new List<Transaction>
        {
            new(new Description("Compras"), new DateOnly(2026, 9, 15), new Money(150.75m), Guid.NewGuid(), Guid.NewGuid()),
            new(new Description("Farmácia"), new DateOnly(2026, 9, 15), new Money(42.5m), Guid.NewGuid(), Guid.NewGuid())
        };

        _transactionQueries.ListAsync(Arg.Any<TransactionListQuery>(), Arg.Any<Page>()).Returns(new PagedResult<Transaction>(transactions, 2));

        var output = await _useCase.Execute(new ListTransactionsInput());

        Assert.Equal(["Compras", "Farmácia"], output.Items.Select(o => o.Description));
        Assert.Equal([150.75m, 42.5m], output.Items.Select(o => o.Value));
        await _transactionQueries.Received(1).ListAsync(Arg.Any<TransactionListQuery>(), Arg.Any<Page>());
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
    public async Task Execute_ReturnsTheTotalTheQueryGives()
    {
        var transaction = new Transaction(new Description("Compras"), new DateOnly(2026, 9, 15), new Money(-1m), Guid.NewGuid(), Guid.NewGuid());
        _transactionQueries.ListAsync(Arg.Any<TransactionListQuery>(), Arg.Any<Page>()).Returns(new PagedResult<Transaction>([transaction], 41));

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
            Type = TransactionType.All,
            CategoryId = null,
            SortBy = TransactionOrderField.Date,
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

    [Fact]
    public async Task Execute_WithDateRef_AsksForTheWholeMonth()
    {
        await _useCase.Execute(new ListTransactionsInput { DateRef = new DateOnly(2026, 8, 15) });

        Assert.Equal(new DateOnly(2026, 8, 1), _query?.From);
        Assert.Equal(new DateOnly(2026, 8, 31), _query?.To);
    }

    [Fact]
    public async Task Execute_WithDateRefInDecember_AsksForTheMonthUpToItsLastDay()
    {
        await _useCase.Execute(new ListTransactionsInput { DateRef = new DateOnly(2026, 12, 31) });

        Assert.Equal(new DateOnly(2026, 12, 1), _query?.From);
        Assert.Equal(new DateOnly(2026, 12, 31), _query?.To);
    }

    [Fact]
    public async Task Execute_WithDateRefInTheLastMonthOfTheCalendar_AsksForTheWholeMonth()
    {
        await _useCase.Execute(new ListTransactionsInput { DateRef = new DateOnly(9999, 12, 15) });

        Assert.Equal(new DateOnly(9999, 12, 1), _query?.From);
        Assert.Equal(new DateOnly(9999, 12, 31), _query?.To);
    }

    [Theory]
    [InlineData(TransactionType.All)]
    [InlineData(TransactionType.In)]
    [InlineData(TransactionType.Out)]
    public async Task Execute_WithType_AsksForThatType(TransactionType type)
    {
        await _useCase.Execute(new ListTransactionsInput { Type = type });

        Assert.Equal(type, _query?.Type);
    }

    [Fact]
    public async Task Execute_WithCategoryId_AsksForThatCategory()
    {
        var categoryId = Guid.NewGuid();

        await _useCase.Execute(new ListTransactionsInput { CategoryId = categoryId });

        Assert.Equal(categoryId, _query?.CategoryId);
    }

    [Theory]
    [InlineData(TransactionOrderField.Date, true)]
    [InlineData(TransactionOrderField.Date, false)]
    [InlineData(TransactionOrderField.Description, true)]
    [InlineData(TransactionOrderField.Description, false)]
    [InlineData(TransactionOrderField.Value, true)]
    [InlineData(TransactionOrderField.Value, false)]
    [InlineData(TransactionOrderField.CategoryName, true)]
    [InlineData(TransactionOrderField.CategoryName, false)]
    [InlineData(TransactionOrderField.AccountName, true)]
    [InlineData(TransactionOrderField.AccountName, false)]
    public async Task Execute_WithOrderBy_AsksForThatFieldAndDirection(TransactionOrderField orderBy, bool ascending)
    {
        await _useCase.Execute(new ListTransactionsInput { OrderBy = orderBy, Asc = ascending });

        Assert.Equal(orderBy, _query?.SortBy);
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
        await _transactionQueries.DidNotReceive().ListAsync(Arg.Any<TransactionListQuery>(), Arg.Any<Page>());
    }
}
