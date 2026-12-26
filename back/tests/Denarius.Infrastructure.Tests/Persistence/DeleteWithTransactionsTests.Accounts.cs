using System.Text.Json;
using Denarius.Application.Accounts.Delete;
using Denarius.Application.Accounts.List;
using Denarius.Application.Categories.List;
using Denarius.Application.Reports.GetCumulativeExpenseComparison;
using Denarius.Application.Reports.GetExpensesByCategory;
using Denarius.Application.Reports.GetIncomeVsExpense;
using Denarius.Application.Reports.GetMonthlySummary;
using Denarius.Application.Reports.ListMonthlyTransactions;
using Denarius.Application.Shared;
using Denarius.Application.Transactions.CheckBatch;
using Denarius.Application.Transactions.Create;
using Denarius.Application.Transactions.Delete;
using Denarius.Application.Transactions.Update;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Persistence;

public partial class DeleteWithTransactionsTests
{
    private const string HasTransactions = "Não é possível excluir uma conta que possui transações associadas.";
    private const string UnknownDestination = "Conta de destino não encontrada.";

    private static DeleteAccountInput Deletion(Account account, Choice choice, Account destination) =>
        new(account.Id, choice == Choice.Delete, choice == Choice.Move ? destination.Id : null);

    private Task DeleteAccountAsync(DeleteAccountInput input, Func<IUnitOfWork, IUnitOfWork>? wrap = null) =>
        RunAsync<IDeleteAccountUseCase>(u => u.Execute(input), wrap);

    /// <summary>
    /// "Carteira" with a transaction of last month, one of today and a future one; "Banco" with two, one of them equal in day and
    /// value to one of "Carteira". A layout with each account as its default.
    /// </summary>
    private sealed record TwoAccounts(Account Wallet, Account Bank, Category Category, Transaction[] OfWallet, Transaction[] OfBank, ImportLayout WalletLayout, ImportLayout BankLayout);

    private async Task<TwoAccounts> SeedBankAsync()
    {
        var bank = NewAccount("Banco");
        var category = NewCategory("Mercado");
        Transaction[] ofBank = [NewTransaction(bank, category, -10m), NewTransaction(bank, category, 100m, new DateOnly(2026, 8, 5))];
        var bankLayout = NewLayout("Extrato do banco", account: bank);
        await SaveAsync([bank, category, .. ofBank, bankLayout]);

        return new TwoAccounts(null!, bank, category, [], ofBank, null!, bankLayout);
    }

    private async Task<TwoAccounts> AddWalletAsync(TwoAccounts seed)
    {
        var wallet = NewAccount("Carteira");
        Transaction[] ofWallet =
        [
            NewTransaction(wallet, seed.Category, -30m, new DateOnly(2026, 8, 20), "Feira"),
            NewTransaction(wallet, seed.Category, -10m),
            NewTransaction(wallet, seed.Category, 500m, new DateOnly(2026, 9, 28), "Venda")
        ];
        var walletLayout = NewLayout("Extrato da carteira", account: wallet);
        await SaveAsync([wallet, .. ofWallet, walletLayout]);

        return seed with { Wallet = wallet, OfWallet = ofWallet, WalletLayout = walletLayout };
    }

    private async Task<TwoAccounts> SeedTwoAccountsAsync() => await AddWalletAsync(await SeedBankAsync());

    /// <summary>The totals of the categories and every report of the month.</summary>
    private async Task<string> TotalsAsync()
    {
        var categories = await RunAsync<IListCategoriesUseCase, ListCategoriesOutput>(u => u.Execute(new ListCategoriesInput()));
        var summary = await RunAsync<IGetMonthlySummaryUseCase, GetMonthlySummaryOutput>(u => u.Execute(new GetMonthlySummaryInput()));
        var byCategory = await RunAsync((IGetExpensesByCategoryUseCase u) => u.Execute(new GetExpensesByCategoryInput()));
        var incomeVsExpense = await RunAsync((IGetIncomeVsExpenseUseCase u) => u.Execute(new GetIncomeVsExpenseInput()));
        var cumulative = await RunAsync((IGetCumulativeExpenseComparisonUseCase u) => u.Execute(new GetCumulativeExpenseComparisonInput()));
        var transactions = await RunAsync((IListMonthlyTransactionsUseCase u) => u.Execute(new ListMonthlyTransactionsInput()));

        return JsonSerializer.Serialize(new object[] { categories, summary, byCategory, incomeVsExpense, cumulative, transactions });
    }

    /// <summary>The default account of the layout, whose update time the deletion does not change.</summary>
    private async Task<Guid?> DefaultAccountOfAsync(ImportLayout layout)
    {
        return (await UntouchedAsync(layout)).DefaultAccountId;
    }

    [Fact]
    public async Task DeleteAccount_DeletingTheTransactions_RemovesThemFromEverywhereAndLeavesTheRest()
    {
        var seed = await SeedBankAsync();
        var totalsOfTheBank = await TotalsAsync();
        var bankBefore = Assert.Single((await ListAccountsAsync()).Items);
        var transactionsBefore = await TransactionsAsync();
        seed = await AddWalletAsync(seed);

        await DeleteAccountAsync(new DeleteAccountInput(seed.Wallet.Id, DeleteTransactions: true));

        Assert.Equal(bankBefore, Assert.Single((await ListAccountsAsync()).Items));
        Assert.Equal(totalsOfTheBank, await TotalsAsync());
        var left = await TransactionsAsync();
        Assert.Equal(transactionsBefore.Select(t => (t.Id, t.UpdatedAt, t.AccountId)), left.Select(t => (t.Id, t.UpdatedAt, t.AccountId)));
        Assert.Equal(seed.OfBank.Sum(t => t.Value.Amount), left.Sum(t => t.Value.Amount));
        Assert.Empty(await DuplicatesAsync(seed.Wallet, seed.OfWallet));
        Assert.Equal([seed.OfBank[0].Id], await DuplicatesAsync(seed.Bank, seed.OfWallet));
        Assert.Null(await DefaultAccountOfAsync(seed.WalletLayout));
        Assert.Equal(seed.Bank.Id, await DefaultAccountOfAsync(seed.BankLayout));
    }

    [Fact]
    public async Task DeleteAccount_MovingTheTransactions_AddsThemToTheDestination()
    {
        var seed = await SeedTwoAccountsAsync();
        var accountsBefore = (await ListAccountsAsync()).Items;
        var totalsBefore = await TotalsAsync();
        var before = (await TransactionsAsync()).ToDictionary(t => t.Id);
        var bankUpdatedAt = accountsBefore.Single(a => a.Id == seed.Bank.Id).UpdatedAt;

        await DeleteAccountAsync(new DeleteAccountInput(seed.Wallet.Id, MoveTransactionsTo: seed.Bank.Id));

        var bank = Assert.Single((await ListAccountsAsync()).Items);
        Assert.Equal(
            (accountsBefore.Sum(a => a.Balance), accountsBefore.Sum(a => a.MonthBalance), accountsBefore.Sum(a => a.CurrentBalance), bankUpdatedAt, false),
            (bank.Balance, bank.MonthBalance, bank.CurrentBalance, bank.UpdatedAt, bank.CanDelete));
        Assert.Equal(totalsBefore, await TotalsAsync());

        var after = await TransactionsAsync();
        Assert.Equal(before.Count, after.Count);
        Assert.Equal(before.Values.Sum(t => t.Value.Amount), after.Sum(t => t.Value.Amount));
        Assert.All(after, t =>
        {
            var old = before[t.Id];
            Assert.Equal(seed.Bank.Id, t.AccountId);
            Assert.Equal((old.Description.Value, old.Date, old.Value.Amount, old.CategoryId, old.CreatedAt), (t.Description.Value, t.Date, t.Value.Amount, t.CategoryId, t.CreatedAt));
            if (old.AccountId == seed.Wallet.Id)
                Assert.True(t.UpdatedAt > old.UpdatedAt);
            else
                Assert.Equal(old.UpdatedAt, t.UpdatedAt);
        });

        // The equal ones of the two accounts stay two, and the moved ones count for the destination.
        Assert.Equal([seed.OfWallet[0].Id], await DuplicatesAsync(seed.Bank, seed.OfWallet[0]));
        Assert.Equal(2, (await DuplicatesAsync(seed.Bank, seed.OfWallet[1], seed.OfWallet[1], seed.OfWallet[1])).Count);
        Assert.Null(await DefaultAccountOfAsync(seed.WalletLayout));
        Assert.Equal(seed.Bank.Id, await DefaultAccountOfAsync(seed.BankLayout));
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task DeleteAccount_WithoutTransactionsAndWithAChoice_DeletesOnlyTheAccount(Choice choice)
    {
        var seed = await SeedBankAsync();
        var empty = NewAccount("Poupança");
        await SaveAsync(empty);
        var transactionsBefore = await TransactionsAsync();

        await DeleteAccountAsync(Deletion(empty, choice, seed.Bank));

        Assert.Equal([seed.Bank.Id], (await AllAsync<Account>()).Select(a => a.Id));
        Assert.Equal(transactionsBefore.Select(t => (t.Id, t.UpdatedAt, t.AccountId)), (await TransactionsAsync()).Select(t => (t.Id, t.UpdatedAt, t.AccountId)));
    }

    [Theory]
    [InlineData("none", true, HasTransactions)]
    [InlineData("both", true, "Escolha só uma opção: excluir as transações ou movê-las.")]
    [InlineData("both", false, "Escolha só uma opção: excluir as transações ou movê-las.")]
    [InlineData("empty", true, "A conta de destino é obrigatória.")]
    [InlineData("empty", false, "A conta de destino é obrigatória.")]
    [InlineData("self", true, "A conta de destino deve ser diferente da conta excluída.")]
    [InlineData("self", false, "A conta de destino deve ser diferente da conta excluída.")]
    [InlineData("unknown", true, UnknownDestination)]
    [InlineData("unknown", false, UnknownDestination)]
    public async Task DeleteAccount_Refused_ChangesNothing(string choice, bool hasTransactions, string message)
    {
        var seed = await SeedTwoAccountsAsync();
        var account = seed.Wallet;
        if (!hasTransactions)
        {
            account = NewAccount("Poupança");
            await SaveAsync(account, NewLayout("Extrato da poupança", account: account));
        }

        var input = choice switch
        {
            "none" => new DeleteAccountInput(account.Id),
            "both" => new DeleteAccountInput(account.Id, true, seed.Bank.Id),
            "empty" => new DeleteAccountInput(account.Id, MoveTransactionsTo: Guid.Empty),
            "self" => new DeleteAccountInput(account.Id, MoveTransactionsTo: account.Id),
            _ => new DeleteAccountInput(account.Id, MoveTransactionsTo: Guid.NewGuid())
        };
        var before = await SnapshotAsync();

        var exception = await Record.ExceptionAsync(() => DeleteAccountAsync(input));

        Assert.IsType(choice == "none" ? typeof(DomainException) : typeof(AppException), exception);
        Assert.Equal(message, exception!.Message);
        Assert.Equal(before, await SnapshotAsync());
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task DeleteAccount_FailingBeforeTheCommit_ChangesNothingAndCanBeRepeated(Choice choice)
    {
        var seed = await SeedTwoAccountsAsync();
        var input = Deletion(seed.Wallet, choice, seed.Bank);
        var before = await SnapshotAsync();

        var exception = await Record.ExceptionAsync(() => DeleteAccountAsync(input,
            inner => new InterruptedUnitOfWork(inner, () => throw new TimeoutException("Lost the database."))));

        Assert.IsType<TimeoutException>(exception);
        Assert.Equal(before, await SnapshotAsync());

        await DeleteAccountAsync(input);
        Assert.Equal([seed.Bank.Id], (await AllAsync<Account>()).Select(a => a.Id));
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task DeleteAccount_RepeatedAfterItWorked_IsNotFoundAndKeepsTheDestination(Choice choice)
    {
        var seed = await SeedTwoAccountsAsync();
        var input = Deletion(seed.Wallet, choice, seed.Bank);
        await DeleteAccountAsync(input);
        var before = await SnapshotAsync();

        await Assert.ThrowsAsync<NotFoundException>(() => DeleteAccountAsync(input));

        Assert.Equal(before, await SnapshotAsync());
        Assert.Equal(choice == Choice.Move ? 5 : 2, (await TransactionsAsync()).Count);
    }

    // The races. One operation stays without committing until the other is seen waiting for it.

    [Theory]
    [InlineData(Choice.None, Choice.None)]
    [InlineData(Choice.Delete, Choice.Delete)]
    [InlineData(Choice.Move, Choice.Move)]
    [InlineData(Choice.Delete, Choice.Move)]
    [InlineData(Choice.Move, Choice.Delete)]
    public async Task Race_TwoDeletionsOfTheSameAccount_OnlyTheFirstOneCounts(Choice first, Choice second)
    {
        var seed = first == Choice.None ? await SeedBankAsync() : await SeedTwoAccountsAsync();
        var account = seed.Wallet;
        if (first == Choice.None)
        {
            account = NewAccount("Poupança");
            await SaveAsync(account);
        }

        await using var parked = await ParkAsync(wrap => DeleteAccountAsync(Deletion(account, first, seed.Bank), wrap));
        var other = DeleteAccountAsync(Deletion(account, second, seed.Bank));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        Assert.IsType<NotFoundException>(await OutcomeAsync(other));

        var left = await TransactionsAsync();
        Assert.Equal(first == Choice.Move ? 5 : 2, left.Count);
        Assert.All(left, t => Assert.Equal(seed.Bank.Id, t.AccountId));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Race_CrossedMoves_TheSecondOneFindsNoDestination(bool firstDeletesTheLowerId)
    {
        var seed = await SeedTwoAccountsAsync();
        Account[] ordered = [.. new[] { seed.Wallet, seed.Bank }.OrderBy(a => a.Id)];
        var (deleted, kept) = firstDeletesTheLowerId ? (ordered[0], ordered[1]) : (ordered[1], ordered[0]);

        await using var parked = await ParkAsync(wrap => DeleteAccountAsync(Deletion(deleted, Choice.Move, kept), wrap));
        var other = DeleteAccountAsync(Deletion(kept, Choice.Move, deleted));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        var refusal = Assert.IsType<AppException>(await OutcomeAsync(other));
        Assert.Equal(UnknownDestination, refusal.Message);

        Assert.Equal([kept.Id], (await AllAsync<Account>()).Select(a => a.Id));
        var left = await TransactionsAsync();
        Assert.Equal(5, left.Count);
        Assert.All(left, t => Assert.Equal(kept.Id, t.AccountId));
    }

    [Fact]
    public async Task Race_CrossedMovesArrivingTogether_DoNotWaitForEachOtherForever()
    {
        var seed = await SeedTwoAccountsAsync();
        Account[] ordered = [.. new[] { seed.Wallet, seed.Bank }.OrderBy(a => a.Id)];
        var (lower, higher) = (ordered[0], ordered[1]);

        // Both start while the lower account is taken, so each gets as far as its first lock on it.
        await using var context = fixture.CreateContext();
        await using var taken = await context.Database.BeginTransactionAsync();
        await context.Database.ExecuteSqlAsync($"""SELECT 1 FROM "Accounts" WHERE "Id" = {lower.Id} FOR UPDATE""");
        var first = DeleteAccountAsync(Deletion(lower, Choice.Move, higher));
        await WaitUntilBlockedAsync(first);
        var second = DeleteAccountAsync(Deletion(higher, Choice.Move, lower));
        await WaitUntilBlockedAsync(second, sessions: 2);

        await taken.CommitAsync();

        Exception?[] outcomes = [await OutcomeAsync(first), await OutcomeAsync(second)];
        var refusal = Assert.IsType<AppException>(Assert.Single(outcomes, o => o is not null));
        Assert.Equal(UnknownDestination, refusal.Message);
        Assert.Single(await AllAsync<Account>());
        Assert.Equal(5, (await TransactionsAsync()).Count);
    }

    [Fact]
    public async Task Race_DestinationDeletedAfterTheMove_TakesTheMovedTransactionsWithIt()
    {
        var seed = await SeedTwoAccountsAsync();

        await using var parked = await ParkAsync(wrap => DeleteAccountAsync(Deletion(seed.Wallet, Choice.Move, seed.Bank), wrap));
        var other = DeleteAccountAsync(Deletion(seed.Bank, Choice.Delete, seed.Wallet));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        Assert.Null(await OutcomeAsync(other));

        Assert.Empty(await AllAsync<Account>());
        Assert.Empty(await TransactionsAsync());
    }

    [Fact]
    public async Task Race_DestinationDeletedBeforeTheMove_RefusesTheMove()
    {
        var seed = await SeedTwoAccountsAsync();

        await using var parked = await ParkAsync(wrap => DeleteAccountAsync(Deletion(seed.Bank, Choice.Delete, seed.Wallet), wrap));
        var other = DeleteAccountAsync(Deletion(seed.Wallet, Choice.Move, seed.Bank));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        var refusal = Assert.IsType<AppException>(await OutcomeAsync(other));
        Assert.Equal(UnknownDestination, refusal.Message);

        Assert.Equal([seed.Wallet.Id], (await AllAsync<Account>()).Select(a => a.Id));
        Assert.Equal(Placement(seed.OfWallet.Select(t => (t.Id, seed.Wallet.Id))), await PlacementAsync());
    }

    /// <summary>Which account each transaction is in.</summary>
    private async Task<List<(Guid, Guid)>> PlacementAsync() =>
        Placement((await TransactionsAsync()).Select(t => (t.Id, t.AccountId)));

    private static List<(Guid, Guid)> Placement(params IEnumerable<Transaction>[] groups) =>
        Placement(groups.SelectMany(g => g).Select(t => (t.Id, t.AccountId)));

    /// <summary>"Carteira", "Banco" and "Outra", the last with one transaction, ready to be moved into "Carteira".</summary>
    private async Task<(TwoAccounts Seed, Account Third, Transaction Outsider)> SeedThreeAccountsAsync()
    {
        var seed = await SeedTwoAccountsAsync();
        var third = NewAccount("Outra");
        var outsider = NewTransaction(third, seed.Category, -7m);
        await SaveAsync(third, outsider);

        return (seed, third, outsider);
    }

    private static UpdateTransactionInput MoveOf(Transaction transaction, Account account) =>
        new(transaction.Description.Value, Sent(transaction.Date), transaction.Value.Amount, transaction.CategoryId, account.Id) { Id = transaction.Id };

    [Theory]
    [InlineData(false, Choice.Delete)]
    [InlineData(false, Choice.Move)]
    [InlineData(false, Choice.None)]
    [InlineData(true, Choice.Delete)]
    [InlineData(true, Choice.Move)]
    [InlineData(true, Choice.None)]
    public async Task Race_TransactionPutInTheAccountDuringTheDeletion_FailsAndRecordsNothing(bool switching, Choice choice)
    {
        var (seed, third, outsider) = await SeedThreeAccountsAsync();
        var account = seed.Wallet;
        if (choice == Choice.None)
        {
            account = NewAccount("Poupança");
            await SaveAsync(account);
        }

        await using var parked = await ParkAsync(wrap => DeleteAccountAsync(Deletion(account, choice, seed.Bank), wrap));
        var other = switching
            ? RunAsync<IUpdateTransactionUseCase>(u => u.Execute(MoveOf(outsider, account)))
            : RunAsync<ICreateTransactionUseCase>(u => u.Execute(NewIn(account, seed.Category)));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        Assert.IsAssignableFrom<DbUpdateException>(await OutcomeAsync(other));

        var expected = choice switch
        {
            Choice.Delete => Placement(seed.OfBank, [outsider]),
            Choice.Move => Placement([.. seed.OfBank.Concat(seed.OfWallet).Select(t => (t.Id, seed.Bank.Id)), (outsider.Id, third.Id)]),
            _ => Placement(seed.OfBank, seed.OfWallet, [outsider])
        };
        Assert.Equal(expected, await PlacementAsync());
    }

    [Theory]
    [InlineData(false, Choice.Delete)]
    [InlineData(false, Choice.Move)]
    [InlineData(false, Choice.None)]
    [InlineData(true, Choice.Delete)]
    [InlineData(true, Choice.Move)]
    [InlineData(true, Choice.None)]
    public async Task Race_TransactionPutInTheAccountBeforeTheDeletion_FollowsTheChoice(bool switching, Choice choice)
    {
        var (seed, third, outsider) = await SeedThreeAccountsAsync();
        var account = seed.Wallet;
        Transaction[] ofAccount = seed.OfWallet;
        if (choice == Choice.None)
        {
            account = NewAccount("Poupança");
            ofAccount = [];
            await SaveAsync(account);
        }

        await using var held = switching
            ? await HoldAsync<IUpdateTransactionUseCase>(u => u.Execute(MoveOf(outsider, account)))
            : await HoldAsync<ICreateTransactionUseCase>(u => u.Execute(NewIn(account, seed.Category)));
        var deletion = DeleteAccountAsync(Deletion(account, choice, seed.Bank));
        await WaitUntilBlockedAsync(deletion);

        await held.CommitAsync();
        var outcome = await OutcomeAsync(deletion);

        var left = await TransactionsAsync();
        var arrived = switching ? outsider.Id : left.SingleOrDefault(t => t.Description.Value == "Nova")?.Id;
        List<(Guid, Guid)> others = [.. seed.OfBank.Select(t => (t.Id, seed.Bank.Id))];
        if (!switching)
            others.Add((outsider.Id, third.Id));
        if (choice == Choice.None)
            others.AddRange(seed.OfWallet.Select(t => (t.Id, seed.Wallet.Id)));

        switch (choice)
        {
            case Choice.Delete:
                Assert.Null(outcome);
                Assert.Equal(Placement(others), await PlacementAsync());
                break;
            case Choice.Move:
                Assert.Null(outcome);
                Assert.Equal(Placement([.. others, .. ofAccount.Select(t => (t.Id, seed.Bank.Id)), (arrived!.Value, seed.Bank.Id)]), await PlacementAsync());
                break;
            default:
                Assert.Equal(HasTransactions, Assert.IsType<DomainException>(outcome).Message);
                Assert.Equal(Placement([.. others, (arrived!.Value, account.Id)]), await PlacementAsync());
                break;
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Race_TransactionPutInTheDestinationDuringTheDeletion_DoesNotWait(bool switching)
    {
        var (seed, _, outsider) = await SeedThreeAccountsAsync();

        await using var parked = await ParkAsync(wrap => DeleteAccountAsync(Deletion(seed.Wallet, Choice.Move, seed.Bank), wrap));
        var other = switching
            ? RunAsync<IUpdateTransactionUseCase>(u => u.Execute(MoveOf(outsider, seed.Bank)))
            : RunAsync<ICreateTransactionUseCase>(u => u.Execute(NewIn(seed.Bank, seed.Category)));

        Assert.Null(await OutcomeAsync(other));
        Assert.Null(await parked.ReleaseAsync());

        var left = await TransactionsAsync();
        Assert.Equal(switching ? 6 : 7, left.Count);
        Assert.Equal(6, left.Count(t => t.AccountId == seed.Bank.Id));
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task Race_TransactionLeavingTheAccountDuringTheDeletion(Choice choice)
    {
        var (seed, third, outsider) = await SeedThreeAccountsAsync();
        var leaving = seed.OfWallet[0];

        await using var parked = await ParkAsync(wrap => DeleteAccountAsync(Deletion(seed.Wallet, choice, seed.Bank), wrap));
        var other = RunAsync<IUpdateTransactionUseCase>(u => u.Execute(MoveOf(leaving, third)));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        var outcome = await OutcomeAsync(other);

        if (choice == Choice.Delete)
        {
            Assert.IsAssignableFrom<DbUpdateException>(outcome);
            Assert.Equal(Placement(seed.OfBank, [outsider]), await PlacementAsync());
        }
        else
        {
            Assert.Null(outcome);
            Assert.Equal(
                Placement([.. seed.OfBank.Concat(seed.OfWallet[1..]).Select(t => (t.Id, seed.Bank.Id)), (leaving.Id, third.Id), (outsider.Id, third.Id)]),
                await PlacementAsync());
        }
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task Race_TransactionLeavingTheAccountBeforeTheDeletion_StaysOutOfIt(Choice choice)
    {
        var (seed, third, outsider) = await SeedThreeAccountsAsync();
        var leaving = seed.OfWallet[0];

        await using var held = await HoldAsync<IUpdateTransactionUseCase>(u => u.Execute(MoveOf(leaving, third)));
        var deletion = DeleteAccountAsync(Deletion(seed.Wallet, choice, seed.Bank));
        await WaitUntilBlockedAsync(deletion);

        await held.CommitAsync();
        Assert.Null(await OutcomeAsync(deletion));

        List<(Guid, Guid)> expected = [.. seed.OfBank.Select(t => (t.Id, seed.Bank.Id)), (leaving.Id, third.Id), (outsider.Id, third.Id)];
        if (choice == Choice.Move)
            expected.AddRange(seed.OfWallet[1..].Select(t => (t.Id, seed.Bank.Id)));
        Assert.Equal(Placement(expected), await PlacementAsync());
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task Race_TransactionDeletedDuringTheDeletion(Choice choice)
    {
        var seed = await SeedTwoAccountsAsync();
        var removed = seed.OfWallet[0];

        await using var parked = await ParkAsync(wrap => DeleteAccountAsync(Deletion(seed.Wallet, choice, seed.Bank), wrap));
        var other = RunAsync<IDeleteTransactionUseCase>(u => u.Execute(new DeleteTransactionInput(removed.Id)));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        var outcome = await OutcomeAsync(other);

        if (choice == Choice.Delete)
        {
            Assert.IsAssignableFrom<DbUpdateException>(outcome);
            Assert.Equal(Placement(seed.OfBank), await PlacementAsync());
        }
        else
        {
            Assert.Null(outcome);
            Assert.Equal(Placement([.. seed.OfBank.Concat(seed.OfWallet[1..]).Select(t => (t.Id, seed.Bank.Id))]), await PlacementAsync());
        }
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task Race_TransactionDeletedBeforeTheDeletion_BothCount(Choice choice)
    {
        var seed = await SeedTwoAccountsAsync();
        var removed = seed.OfWallet[0];

        await using var held = await HoldAsync<IDeleteTransactionUseCase>(u => u.Execute(new DeleteTransactionInput(removed.Id)));
        var deletion = DeleteAccountAsync(Deletion(seed.Wallet, choice, seed.Bank));
        await WaitUntilBlockedAsync(deletion);

        await held.CommitAsync();
        Assert.Null(await OutcomeAsync(deletion));

        List<(Guid, Guid)> expected = [.. seed.OfBank.Select(t => (t.Id, seed.Bank.Id))];
        if (choice == Choice.Move)
            expected.AddRange(seed.OfWallet[1..].Select(t => (t.Id, seed.Bank.Id)));
        Assert.Equal(Placement(expected), await PlacementAsync());
    }
}
