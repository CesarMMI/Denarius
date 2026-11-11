using Denarius.Application.IO.Accounts;
using Denarius.Application.UseCases.Accounts.List;
using Denarius.Domain.Entities;
using Denarius.Domain.Repositories;
using Denarius.Domain.ValueObjects;
using NSubstitute;

namespace Denarius.Application.Tests.UseCases.Accounts.List;

public class ListAccountsUseCaseTests
{
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly TimeProvider _timeProvider = Substitute.For<TimeProvider>();
    private readonly IListAccountsUseCase _useCase;
    private AccountListQuery? _query;

    public ListAccountsUseCaseTests()
    {
        // 2026-09-10 in São Paulo (UTC-3), already 2026-09-11 in UTC.
        _timeProvider.GetUtcNow().Returns(new DateTimeOffset(2026, 9, 11, 1, 0, 0, TimeSpan.Zero));
        _accountRepository.ListWithBalancesAsync(Arg.Do<AccountListQuery>(q => _query = q)).Returns([]);
        _useCase = new ListAccountsUseCase(_accountRepository, _timeProvider);
    }

    [Fact]
    public async Task Execute_ReturnsTheAccountsInTheRepositoryOrderWithTheirBalances()
    {
        var bank = new Account("Banco", new Color("#0000FF"));
        var wallet = new Account("Carteira", new Color("#00FF00"));
        _accountRepository.ListWithBalancesAsync(Arg.Any<AccountListQuery>()).Returns(
        [
            new AccountBalances(bank, 100m, -20m, 120m, true),
            new AccountBalances(wallet, 0m, 0m, 0m, false)
        ]);

        var output = (await _useCase.Execute(new ListAccountsInput())).ToList();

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
    public async Task Execute_WithoutDateRef_UsesTheCurrentMonthAndTodayInSaoPaulo()
    {
        await _useCase.Execute(new ListAccountsInput());

        Assert.Equal(new DateOnly(2026, 9, 1), _query?.MonthStart);
        Assert.Equal(new DateOnly(2026, 9, 11), _query?.Tomorrow);
    }

    [Theory]
    [InlineData(DateTimeKind.Utc)]
    [InlineData(DateTimeKind.Unspecified)]
    [InlineData(DateTimeKind.Local)]
    public async Task Execute_WithDateRef_UsesItsMonthButKeepsToday(DateTimeKind kind)
    {
        await _useCase.Execute(new ListAccountsInput(dateRef: DateTime.SpecifyKind(new DateTime(2026, 3, 31, 23, 0, 0), kind)));

        Assert.Equal(new DateOnly(2026, 3, 1), _query?.MonthStart);
        Assert.Equal(new DateOnly(2026, 9, 11), _query?.Tomorrow);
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
        await _useCase.Execute(new ListAccountsInput(name: name));

        Assert.Equal(expected, _query?.Name);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Execute_WithTransaction_AsksForIt(bool withTransaction)
    {
        await _useCase.Execute(new ListAccountsInput(withTransaction: withTransaction));

        Assert.Equal(withTransaction, _query?.WithTransaction);
    }

    [Theory]
    [InlineData(AccountBalanceSign.All, BalanceSign.All)]
    [InlineData(AccountBalanceSign.Positive, BalanceSign.Positive)]
    [InlineData(AccountBalanceSign.Negative, BalanceSign.Negative)]
    [InlineData(AccountBalanceSign.Zero, BalanceSign.Zero)]
    public async Task Execute_WithBalanceSign_AsksForIt(AccountBalanceSign sign, BalanceSign expected)
    {
        await _useCase.Execute(new ListAccountsInput(balanceSign: sign));

        Assert.Equal(expected, _query?.BalanceSign);
    }

    [Theory]
    [InlineData(AccountOrderField.Name, AccountSortField.Name, true)]
    [InlineData(AccountOrderField.Balance, AccountSortField.Balance, false)]
    [InlineData(AccountOrderField.MonthBalance, AccountSortField.MonthBalance, true)]
    [InlineData(AccountOrderField.CurrentBalance, AccountSortField.CurrentBalance, false)]
    public async Task Execute_WithOrder_AsksForIt(AccountOrderField orderBy, AccountSortField expected, bool ascending)
    {
        await _useCase.Execute(new ListAccountsInput(orderBy: orderBy, ascending: ascending));

        Assert.Equal(expected, _query?.SortBy);
        Assert.Equal(ascending, _query?.Ascending);
    }
}
