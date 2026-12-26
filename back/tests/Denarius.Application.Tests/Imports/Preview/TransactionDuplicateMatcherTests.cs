using Denarius.Application.Imports.Preview;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using NSubstitute;

namespace Denarius.Application.Tests.Imports.Preview;

public class TransactionDuplicateMatcherTests
{
    private static readonly DateOnly Day = new(2026, 11, 5);

    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly TransactionDuplicateMatcher _matcher;

    private readonly Guid _account = Guid.NewGuid();
    private readonly Guid _category = Guid.NewGuid();
    private readonly List<Transaction> _registered = [];
    private readonly List<(IReadOnlyCollection<Guid> Accounts, DateOnly From, DateOnly To, IReadOnlyCollection<decimal> Values)> _asked = [];
    private int _created;

    public TransactionDuplicateMatcherTests()
    {
        _transactionRepository
            .ListForDuplicateCheckAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<DateOnly>(), Arg.Any<DateOnly>(), Arg.Any<IReadOnlyCollection<decimal>>())
            .Returns(call =>
            {
                var (accounts, from, to, values) = (call.ArgAt<IReadOnlyCollection<Guid>>(0), call.ArgAt<DateOnly>(1), call.ArgAt<DateOnly>(2), call.ArgAt<IReadOnlyCollection<decimal>>(3));
                _asked.Add((accounts, from, to, values));
                IReadOnlyList<Transaction> found = _registered
                    .Where(t => accounts.Contains(t.AccountId) && values.Contains(t.Value.Amount))
                    .Where(t => t.Date >= from && t.Date <= to)
                    .OrderBy(t => t.CreatedAt).ThenBy(t => t.Id.ToString(), StringComparer.Ordinal)
                    .ToList();
                return Task.FromResult(found);
            });
        _matcher = new TransactionDuplicateMatcher(_transactionRepository);
    }

    private Transaction Register(string? description, DateOnly day, decimal value, Guid? account = null)
    {
        var transaction = new Transaction(new Description(description), day, new Money(value), _category, account ?? _account, new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMinutes(_created++));
        _registered.Add(transaction);
        return transaction;
    }

    private TransactionDuplicateKey Key(DateOnly? day = null, decimal value = -42.90m, Guid? account = null) => new(account ?? _account, day ?? Day, value);

    private async Task<List<(int Index, Guid TransactionId, string Description)>> MatchAsync(params TransactionDuplicateKey[] keys) =>
        (await _matcher.MatchAsync(keys)).Select(d => (d.Index, d.TransactionId, d.Description)).ToList();

    [Fact]
    public async Task MatchAsync_NoKeys_DoesNotQueryAndMatchesNothing()
    {
        Register("Café", Day, -42.90m);

        var matches = await MatchAsync();

        Assert.Empty(matches);
        Assert.Empty(_asked);
    }

    [Fact]
    public async Task MatchAsync_KeyWithTheSameAccountDayAndValue_PairsItWithTheRegisteredTransaction()
    {
        var registered = Register("FARMACIA", Day, -42.90m);

        var matches = await MatchAsync(Key(value: -1m), Key());

        Assert.Equal([(1, registered.Id, "FARMACIA")], matches);
    }

    [Fact]
    public async Task MatchAsync_OtherAccountDayValueOrSign_MatchesNothing()
    {
        Register("A", Day, -42.90m);

        var matches = await MatchAsync(
            Key(account: Guid.NewGuid()),
            Key(day: Day.AddDays(-1)),
            Key(day: Day.AddDays(1)),
            Key(value: -42.91m),
            Key(value: 42.90m));

        Assert.Empty(matches);
    }

    [Fact]
    public async Task MatchAsync_TwoEqualKeysAndOneRegistered_PairsOnlyTheFirst()
    {
        var registered = Register("Café", Day, -5m);

        var matches = await MatchAsync(Key(value: -5m), Key(value: -5m));

        Assert.Equal([(0, registered.Id, "Café")], matches);
    }

    [Fact]
    public async Task MatchAsync_EqualKeysAndEqualRegistered_PairsThemInTheKeyAndRegistrationOrder()
    {
        var first = Register("Primeira", Day, -5m);
        var second = Register("Segunda", Day, -5m);

        var matches = await MatchAsync(Key(value: -5m), Key(value: -5m), Key(value: -5m));

        Assert.Equal([(0, first.Id, "Primeira"), (1, second.Id, "Segunda")], matches);
    }

    [Fact]
    public async Task MatchAsync_AsksOnceWithTheDistinctAccountsAndValuesAndTheDayRange()
    {
        var other = Guid.NewGuid();

        await MatchAsync(Key(Day, -1m), Key(Day.AddDays(9), -1m, other), Key(Day.AddDays(-3), -2m));

        var asked = Assert.Single(_asked);
        Assert.Equivalent(new[] { _account, other }, asked.Accounts, strict: true);
        Assert.Equal(Day.AddDays(-3), asked.From);
        Assert.Equal(Day.AddDays(9), asked.To);
        Assert.Equivalent(new[] { -1m, -2m }, asked.Values, strict: true);
    }
}
