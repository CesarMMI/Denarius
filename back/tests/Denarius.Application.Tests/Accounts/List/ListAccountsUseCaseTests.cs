using Denarius.Application.Accounts.List;
using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;
using NSubstitute;

namespace Denarius.Application.Tests.Accounts.List;

public class ListAccountsUseCaseTests
{
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly TimeProvider _timeProvider = Substitute.For<TimeProvider>();
    private readonly IListAccountsUseCase _useCase;
    private AccountListQuery? _query;
    private Page? _page;

    public ListAccountsUseCaseTests()
    {
        // 2026-09-10 in São Paulo (UTC-3), already 2026-09-11 in UTC.
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 9, 11, 1, 0, 0, TimeSpan.Zero));
        _accountRepository.ListWithBalancesAsync(Arg.Do<AccountListQuery>(q => _query = q), Arg.Do<Page>(p => _page = p))
            .Returns(new PagedResult<AccountBalances>([], 0));
        _useCase = new ListAccountsUseCase(_accountRepository, _timeProvider);
    }

    [Fact]
    public async Task Execute_ReturnsTheAccountsInTheRepositoryOrderWithTheirBalances()
    {
        var bank = new Account(new Name("Banco"), new Color("#0000FF"));
        var wallet = new Account(new Name("Carteira"), new Color("#00FF00"));
        _accountRepository.ListWithBalancesAsync(Arg.Any<AccountListQuery>(), Arg.Any<Page>()).Returns(new PagedResult<AccountBalances>(
        [
            new AccountBalances(bank, 100m, -20m, 120m, true),
            new AccountBalances(wallet, 0m, 0m, 0m, false)
        ], 2));

        var output = (await _useCase.Execute(new ListAccountsInput())).Items.ToList();

        Assert.Equal([bank.Id, wallet.Id], output.Select(o => o.Id));
        var first = output[0];
        Assert.Equal("Banco", first.Name);
        Assert.Equal("#0000FF", first.Color);
        Assert.Equal(100m, first.Balance);
        Assert.Equal(-20m, first.MonthBalance);
        Assert.Equal(120m, first.CurrentBalance);
        Assert.False(first.CanDelete);
        Assert.True(output[1].CanDelete);
    }

    [Fact]
    public async Task Execute_WithoutPage_AsksForTheFirstPageWithTheDefaultSize()
    {
        await _useCase.Execute(new ListAccountsInput());

        Assert.Equal(new Page(1, 10), _page);
    }

    [Fact]
    public async Task Execute_WithPage_AsksForThatPageAndReturnsTheTotal()
    {
        var bank = new Account(new Name("Banco"), new Color("#0000FF"));
        _accountRepository.ListWithBalancesAsync(Arg.Do<AccountListQuery>(q => _query = q), Arg.Do<Page>(p => _page = p))
            .Returns(new PagedResult<AccountBalances>([new AccountBalances(bank, 1m, 1m, 1m, true)], 23));

        var output = await _useCase.Execute(new ListAccountsInput { Page = 3, PageSize = 10 });

        Assert.Equal(new Page(3, 10), _page);
        Assert.Equal(bank.Id, Assert.Single(output.Items).Id);
        Assert.Equal(23, output.Total);
    }

    [Fact]
    public async Task Execute_WithoutDateRef_UsesTheCurrentMonthAndTodayInSaoPaulo()
    {
        await _useCase.Execute(new ListAccountsInput());

        Assert.Equal(new DateOnly(2026, 9, 1), _query?.MonthStart);
        Assert.Equal(new DateOnly(2026, 9, 30), _query?.MonthEnd);
        Assert.Equal(new DateOnly(2026, 9, 10), _query?.Today);
    }

    [Theory]
    [InlineData(DateTimeKind.Utc)]
    [InlineData(DateTimeKind.Unspecified)]
    [InlineData(DateTimeKind.Local)]
    public async Task Execute_WithDateRef_UsesItsMonthButKeepsToday(DateTimeKind kind)
    {
        await _useCase.Execute(new ListAccountsInput { DateRef = DateTime.SpecifyKind(new DateTime(2026, 3, 31, 23, 0, 0), kind) });

        Assert.Equal(new DateOnly(2026, 3, 1), _query?.MonthStart);
        Assert.Equal(new DateOnly(2026, 3, 31), _query?.MonthEnd);
        Assert.Equal(new DateOnly(2026, 9, 10), _query?.Today);
    }

    [Fact]
    public async Task Execute_WithDateRefInTheLastMonthOfTheCalendar_AsksForTheWholeMonth()
    {
        await _useCase.Execute(new ListAccountsInput { DateRef = new DateTime(9999, 12, 15) });

        Assert.Equal(new DateOnly(9999, 12, 1), _query?.MonthStart);
        Assert.Equal(new DateOnly(9999, 12, 31), _query?.MonthEnd);
        Assert.Equal(new DateOnly(2026, 9, 10), _query?.Today);
    }

    [Fact]
    public async Task Execute_WithoutFilters_AsksForEveryAccountByNameAscending()
    {
        await _useCase.Execute(new ListAccountsInput());

        Assert.Null(_query?.Name);
        Assert.Null(_query?.WithTransaction);
        Assert.Equal(BalanceSign.All, _query?.BalanceSign);
        Assert.Equal(AccountSortField.Name, _query?.SortBy);
        Assert.True(_query?.Ascending);
    }

    [Theory]
    [InlineData(" Banco ", "Banco")]
    [InlineData("   ", null)]
    public async Task Execute_WithName_TrimsIt(string name, string? expected)
    {
        await _useCase.Execute(new ListAccountsInput { Name = name });

        Assert.Equal(expected, _query?.Name);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Execute_WithTransaction_AsksForIt(bool withTransaction)
    {
        await _useCase.Execute(new ListAccountsInput { WithTransaction = withTransaction });

        Assert.Equal(withTransaction, _query?.WithTransaction);
    }

    [Theory]
    [InlineData(AccountBalanceSign.All, BalanceSign.All)]
    [InlineData(AccountBalanceSign.Positive, BalanceSign.Positive)]
    [InlineData(AccountBalanceSign.Negative, BalanceSign.Negative)]
    [InlineData(AccountBalanceSign.Zero, BalanceSign.Zero)]
    public async Task Execute_WithBalanceSign_AsksForIt(AccountBalanceSign sign, BalanceSign expected)
    {
        await _useCase.Execute(new ListAccountsInput { BalanceSign = sign });

        Assert.Equal(expected, _query?.BalanceSign);
    }

    [Theory]
    [InlineData(AccountOrderField.Name, AccountSortField.Name, true)]
    [InlineData(AccountOrderField.Balance, AccountSortField.Balance, false)]
    [InlineData(AccountOrderField.MonthBalance, AccountSortField.MonthBalance, true)]
    [InlineData(AccountOrderField.CurrentBalance, AccountSortField.CurrentBalance, false)]
    public async Task Execute_WithOrder_AsksForIt(AccountOrderField orderBy, AccountSortField expected, bool ascending)
    {
        await _useCase.Execute(new ListAccountsInput { OrderBy = orderBy, Asc = ascending });

        Assert.Equal(expected, _query?.SortBy);
        Assert.Equal(ascending, _query?.Ascending);
    }

    [Theory]
    [InlineData("a\0b")]
    [InlineData(" \0 ")]
    public async Task Execute_WithNameWithTheNullCharacter_IsRefusedWithoutSearching(string text)
    {
        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new ListAccountsInput { Name = text }));

        Assert.Equal("O texto da busca tem um caractere inválido.", exception.Message);
        await _accountRepository.DidNotReceive().ListWithBalancesAsync(Arg.Any<AccountListQuery>(), Arg.Any<Page>());
    }
}
