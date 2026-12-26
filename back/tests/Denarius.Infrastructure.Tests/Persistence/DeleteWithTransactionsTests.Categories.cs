using System.Text.Json;
using Denarius.Application.Categories.Delete;
using Denarius.Application.Categories.List;
using Denarius.Application.Reports.GetCumulativeExpenseComparison;
using Denarius.Application.Reports.GetExpensesByCategory;
using Denarius.Application.Reports.GetIncomeVsExpense;
using Denarius.Application.Reports.GetMonthlySummary;
using Denarius.Application.Reports.ListMonthlyTransactions;
using Denarius.Application.Shared;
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
    private const string CategoryHasTransactions = "Não é possível excluir uma categoria que possui transações associadas.";
    private const string UnknownCategoryDestination = "Categoria de destino não encontrada.";

    private static DeleteCategoryInput Deletion(Category category, Choice choice, Category destination) =>
        new(category.Id, choice == Choice.Delete, choice == Choice.Move ? destination.Id : null);

    private Task DeleteCategoryAsync(DeleteCategoryInput input, Func<IUnitOfWork, IUnitOfWork>? wrap = null) =>
        RunAsync<IDeleteCategoryUseCase>(u => u.Execute(input), wrap);

    /// <summary>
    /// "Lanches" with a transaction of last month, one of today and a future one; "Mercado" with two, one of them equal in day and
    /// value to one of "Lanches". All in the same account. A layout with each category as its default.
    /// </summary>
    private sealed record TwoCategories(Account Account, Category Snacks, Category Market, Transaction[] OfSnacks, Transaction[] OfMarket, ImportLayout SnacksLayout, ImportLayout MarketLayout);

    private async Task<TwoCategories> SeedMarketAsync()
    {
        var account = NewAccount("Carteira");
        var market = NewCategory("Mercado");
        Transaction[] ofMarket = [NewTransaction(account, market, -10m), NewTransaction(account, market, -100m, new DateOnly(2026, 8, 5))];
        var marketLayout = NewLayout("Extrato do mercado", category: market);
        await SaveAsync([account, market, .. ofMarket, marketLayout]);

        return new TwoCategories(account, null!, market, [], ofMarket, null!, marketLayout);
    }

    private async Task<TwoCategories> AddSnacksAsync(TwoCategories seed)
    {
        var snacks = NewCategory("Lanches");
        Transaction[] ofSnacks =
        [
            NewTransaction(seed.Account, snacks, -30m, new DateOnly(2026, 8, 20), "Padaria"),
            NewTransaction(seed.Account, snacks, -10m),
            NewTransaction(seed.Account, snacks, 500m, new DateOnly(2026, 9, 28), "Venda")
        ];
        var snacksLayout = NewLayout("Extrato dos lanches", category: snacks);
        await SaveAsync([snacks, .. ofSnacks, snacksLayout]);

        return seed with { Snacks = snacks, OfSnacks = ofSnacks, SnacksLayout = snacksLayout };
    }

    private async Task<TwoCategories> SeedTwoCategoriesAsync() => await AddSnacksAsync(await SeedMarketAsync());

    private Task<ListCategoriesOutput> ListCategoriesAsync(DateOnly? month = null) =>
        RunAsync<IListCategoriesUseCase, ListCategoriesOutput>(u => u.Execute(new ListCategoriesInput { DateRef = month?.ToDateTime(TimeOnly.MinValue) }));

    /// <summary>Every report, of the current month and of the past one.</summary>
    private async Task<string> ReportsAsync()
    {
        List<object> reports = [];
        foreach (var month in new[] { new YearMonth(2026, 8), new YearMonth(2026, 9) })
        {
            reports.Add(await RunAsync<IGetMonthlySummaryUseCase, GetMonthlySummaryOutput>(u => u.Execute(new GetMonthlySummaryInput { Month = month })));
            reports.Add(await RunAsync((IGetExpensesByCategoryUseCase u) => u.Execute(new GetExpensesByCategoryInput { Month = month })));
            reports.Add(await RunAsync((IGetIncomeVsExpenseUseCase u) => u.Execute(new GetIncomeVsExpenseInput { Month = month })));
            reports.Add(await RunAsync((IGetCumulativeExpenseComparisonUseCase u) => u.Execute(new GetCumulativeExpenseComparisonInput { Month = month })));
            reports.Add(await RunAsync((IListMonthlyTransactionsUseCase u) => u.Execute(new ListMonthlyTransactionsInput { Month = month })));
        }

        return JsonSerializer.Serialize(reports);
    }

    /// <summary>The default category of the layout.</summary>
    private async Task<Guid?> DefaultCategoryOfAsync(ImportLayout layout) => (await UntouchedAsync(layout)).DefaultCategoryId;

    [Fact]
    public async Task DeleteCategory_DeletingTheTransactions_RemovesThemFromEverywhereAndLeavesTheRest()
    {
        var seed = await SeedMarketAsync();
        var reportsOfTheMarket = await ReportsAsync();
        var accountBefore = Assert.Single((await ListAccountsAsync()).Items);
        var marketBefore = JsonSerializer.Serialize(await ListCategoriesAsync());
        var transactionsBefore = await TransactionsAsync();
        seed = await AddSnacksAsync(seed);

        await DeleteCategoryAsync(new DeleteCategoryInput(seed.Snacks.Id, DeleteTransactions: true));

        Assert.Equal(marketBefore, JsonSerializer.Serialize(await ListCategoriesAsync()));
        Assert.Equal(reportsOfTheMarket, await ReportsAsync());
        var account = Assert.Single((await ListAccountsAsync()).Items);
        Assert.Equal(
            (accountBefore.Balance, accountBefore.MonthBalance, accountBefore.CurrentBalance),
            (account.Balance, account.MonthBalance, account.CurrentBalance));
        var left = await TransactionsAsync();
        Assert.Equal(transactionsBefore.Select(t => (t.Id, t.UpdatedAt, t.CategoryId)), left.Select(t => (t.Id, t.UpdatedAt, t.CategoryId)));
        Assert.Equal(seed.OfMarket.Sum(t => t.Value.Amount), left.Sum(t => t.Value.Amount));
        // Only the one of "Mercado" equal in day and value to one of "Lanches" still counts.
        Assert.Equal([seed.OfMarket[0].Id], await DuplicatesAsync(seed.Account, seed.OfSnacks));
        Assert.Null(await DefaultCategoryOfAsync(seed.SnacksLayout));
        Assert.Equal(seed.Market.Id, await DefaultCategoryOfAsync(seed.MarketLayout));
    }

    [Fact]
    public async Task DeleteCategory_MovingTheTransactions_LeavesThemAsIfTheyHadAlwaysBeenOfTheDestination()
    {
        var seed = await SeedTwoCategoriesAsync();
        var snacksIds = seed.OfSnacks.Select(t => t.Id).ToList();

        // The reports as they are when every transaction is of "Mercado", to compare with.
        await SetCategoryAsync(snacksIds, seed.Market.Id);
        var reportsAllInTheMarket = await ReportsAsync();
        await SetCategoryAsync(snacksIds, seed.Snacks.Id);
        Assert.NotEqual(reportsAllInTheMarket, await ReportsAsync());

        var accountBefore = Assert.Single((await ListAccountsAsync()).Items);
        DateOnly?[] periods = [null, new DateOnly(2026, 8, 1), new DateOnly(2026, 9, 1)];
        List<(int Count, decimal Balance)> expected = [];
        foreach (var period in periods)
        {
            var items = (await ListCategoriesAsync(period)).Items.ToList();
            expected.Add((items.Sum(c => c.TransactionCount), items.Sum(c => c.Balance)));
        }

        var marketUpdatedAt = (await ListCategoriesAsync()).Items.Single(c => c.Id == seed.Market.Id).UpdatedAt;
        var before = (await TransactionsAsync()).ToDictionary(t => t.Id);

        await DeleteCategoryAsync(new DeleteCategoryInput(seed.Snacks.Id, MoveTransactionsTo: seed.Market.Id));

        foreach (var (period, totals) in periods.Zip(expected))
        {
            var market = Assert.Single((await ListCategoriesAsync(period)).Items);
            Assert.Equal((seed.Market.Id, totals.Count, totals.Balance, marketUpdatedAt, false), (market.Id, market.TransactionCount, market.Balance, market.UpdatedAt, market.CanDelete));
        }

        Assert.Equal(reportsAllInTheMarket, await ReportsAsync());
        var account = Assert.Single((await ListAccountsAsync()).Items);
        Assert.Equal(
            (accountBefore.Balance, accountBefore.MonthBalance, accountBefore.CurrentBalance),
            (account.Balance, account.MonthBalance, account.CurrentBalance));

        var after = await TransactionsAsync();
        Assert.Equal(before.Count, after.Count);
        Assert.Equal(before.Values.Sum(t => t.Value.Amount), after.Sum(t => t.Value.Amount));
        Assert.All(after, t =>
        {
            var old = before[t.Id];
            Assert.Equal(seed.Market.Id, t.CategoryId);
            Assert.Equal((old.Description.Value, old.Date, old.Value.Amount, old.AccountId, old.CreatedAt), (t.Description.Value, t.Date, t.Value.Amount, t.AccountId, t.CreatedAt));
            if (old.CategoryId == seed.Snacks.Id)
                Assert.True(t.UpdatedAt > old.UpdatedAt);
            else
                Assert.Equal(old.UpdatedAt, t.UpdatedAt);
        });

        // The equal ones of the two categories stay two.
        Assert.Equal(2, (await DuplicatesAsync(seed.Account, seed.OfMarket[0], seed.OfMarket[0], seed.OfMarket[0])).Count);
        Assert.Null(await DefaultCategoryOfAsync(seed.SnacksLayout));
        Assert.Equal(seed.Market.Id, await DefaultCategoryOfAsync(seed.MarketLayout));
    }

    private async Task SetCategoryAsync(IReadOnlyCollection<Guid> transactionIds, Guid categoryId)
    {
        await using var context = fixture.CreateContext();
        await context.Set<Transaction>().Where(t => transactionIds.Contains(t.Id))
            .ExecuteUpdateAsync(setters => setters.SetProperty(t => t.CategoryId, categoryId));
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task DeleteCategory_WithoutTransactionsAndWithAChoice_DeletesOnlyTheCategory(Choice choice)
    {
        var seed = await SeedMarketAsync();
        var empty = NewCategory("Viagem");
        await SaveAsync(empty);
        var transactionsBefore = await TransactionsAsync();

        await DeleteCategoryAsync(Deletion(empty, choice, seed.Market));

        Assert.Equal([seed.Market.Id], (await AllAsync<Category>()).Select(c => c.Id));
        Assert.Equal(transactionsBefore.Select(t => (t.Id, t.UpdatedAt, t.CategoryId)), (await TransactionsAsync()).Select(t => (t.Id, t.UpdatedAt, t.CategoryId)));
    }

    [Theory]
    [InlineData("none", true, CategoryHasTransactions)]
    [InlineData("both", true, "Escolha só uma opção: excluir as transações ou movê-las.")]
    [InlineData("both", false, "Escolha só uma opção: excluir as transações ou movê-las.")]
    [InlineData("empty", true, "A categoria de destino é obrigatória.")]
    [InlineData("empty", false, "A categoria de destino é obrigatória.")]
    [InlineData("self", true, "A categoria de destino deve ser diferente da categoria excluída.")]
    [InlineData("self", false, "A categoria de destino deve ser diferente da categoria excluída.")]
    [InlineData("unknown", true, UnknownCategoryDestination)]
    [InlineData("unknown", false, UnknownCategoryDestination)]
    public async Task DeleteCategory_Refused_ChangesNothing(string choice, bool hasTransactions, string message)
    {
        var seed = await SeedTwoCategoriesAsync();
        var category = seed.Snacks;
        if (!hasTransactions)
        {
            category = NewCategory("Viagem");
            await SaveAsync(category, NewLayout("Extrato da viagem", category: category));
        }

        var input = choice switch
        {
            "none" => new DeleteCategoryInput(category.Id),
            "both" => new DeleteCategoryInput(category.Id, true, seed.Market.Id),
            "empty" => new DeleteCategoryInput(category.Id, MoveTransactionsTo: Guid.Empty),
            "self" => new DeleteCategoryInput(category.Id, MoveTransactionsTo: category.Id),
            _ => new DeleteCategoryInput(category.Id, MoveTransactionsTo: Guid.NewGuid())
        };
        var before = await SnapshotAsync();

        var exception = await Record.ExceptionAsync(() => DeleteCategoryAsync(input));

        Assert.IsType(choice == "none" ? typeof(DomainException) : typeof(AppException), exception);
        Assert.Equal(message, exception!.Message);
        Assert.Equal(before, await SnapshotAsync());
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task DeleteCategory_FailingBeforeTheCommit_ChangesNothingAndCanBeRepeated(Choice choice)
    {
        var seed = await SeedTwoCategoriesAsync();
        var input = Deletion(seed.Snacks, choice, seed.Market);
        var before = await SnapshotAsync();

        var exception = await Record.ExceptionAsync(() => DeleteCategoryAsync(input,
            inner => new InterruptedUnitOfWork(inner, () => throw new TimeoutException("Lost the database."))));

        Assert.IsType<TimeoutException>(exception);
        Assert.Equal(before, await SnapshotAsync());

        await DeleteCategoryAsync(input);
        Assert.Equal([seed.Market.Id], (await AllAsync<Category>()).Select(c => c.Id));
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task DeleteCategory_RepeatedAfterItWorked_IsNotFoundAndKeepsTheDestination(Choice choice)
    {
        var seed = await SeedTwoCategoriesAsync();
        var input = Deletion(seed.Snacks, choice, seed.Market);
        await DeleteCategoryAsync(input);
        var before = await SnapshotAsync();

        await Assert.ThrowsAsync<NotFoundException>(() => DeleteCategoryAsync(input));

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
    public async Task Race_TwoDeletionsOfTheSameCategory_OnlyTheFirstOneCounts(Choice first, Choice second)
    {
        var seed = first == Choice.None ? await SeedMarketAsync() : await SeedTwoCategoriesAsync();
        var category = seed.Snacks;
        if (first == Choice.None)
        {
            category = NewCategory("Viagem");
            await SaveAsync(category);
        }

        await using var parked = await ParkAsync(wrap => DeleteCategoryAsync(Deletion(category, first, seed.Market), wrap));
        var other = DeleteCategoryAsync(Deletion(category, second, seed.Market));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        Assert.IsType<NotFoundException>(await OutcomeAsync(other));

        var left = await TransactionsAsync();
        Assert.Equal(first == Choice.Move ? 5 : 2, left.Count);
        Assert.All(left, t => Assert.Equal(seed.Market.Id, t.CategoryId));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Race_CrossedCategoryMoves_TheSecondOneFindsNoDestination(bool firstDeletesTheLowerId)
    {
        var seed = await SeedTwoCategoriesAsync();
        Category[] ordered = [.. new[] { seed.Snacks, seed.Market }.OrderBy(c => c.Id)];
        var (deleted, kept) = firstDeletesTheLowerId ? (ordered[0], ordered[1]) : (ordered[1], ordered[0]);

        await using var parked = await ParkAsync(wrap => DeleteCategoryAsync(Deletion(deleted, Choice.Move, kept), wrap));
        var other = DeleteCategoryAsync(Deletion(kept, Choice.Move, deleted));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        var refusal = Assert.IsType<AppException>(await OutcomeAsync(other));
        Assert.Equal(UnknownCategoryDestination, refusal.Message);

        Assert.Equal([kept.Id], (await AllAsync<Category>()).Select(c => c.Id));
        var left = await TransactionsAsync();
        Assert.Equal(5, left.Count);
        Assert.All(left, t => Assert.Equal(kept.Id, t.CategoryId));
    }

    [Fact]
    public async Task Race_CrossedCategoryMovesArrivingTogether_DoNotWaitForEachOtherForever()
    {
        var seed = await SeedTwoCategoriesAsync();
        Category[] ordered = [.. new[] { seed.Snacks, seed.Market }.OrderBy(c => c.Id)];
        var (lower, higher) = (ordered[0], ordered[1]);

        // Both start while the lower category is taken, so each gets as far as its first lock on it.
        await using var context = fixture.CreateContext();
        await using var taken = await context.Database.BeginTransactionAsync();
        await context.Database.ExecuteSqlAsync($"""SELECT 1 FROM "Categories" WHERE "Id" = {lower.Id} FOR UPDATE""");
        var first = DeleteCategoryAsync(Deletion(lower, Choice.Move, higher));
        await WaitUntilBlockedAsync(first);
        var second = DeleteCategoryAsync(Deletion(higher, Choice.Move, lower));
        await WaitUntilBlockedAsync(second, sessions: 2);

        await taken.CommitAsync();

        Exception?[] outcomes = [await OutcomeAsync(first), await OutcomeAsync(second)];
        var refusal = Assert.IsType<AppException>(Assert.Single(outcomes, o => o is not null));
        Assert.Equal(UnknownCategoryDestination, refusal.Message);
        Assert.Single(await AllAsync<Category>());
        Assert.Equal(5, (await TransactionsAsync()).Count);
    }

    [Fact]
    public async Task Race_DestinationCategoryDeletedAfterTheMove_TakesTheMovedTransactionsWithIt()
    {
        var seed = await SeedTwoCategoriesAsync();

        await using var parked = await ParkAsync(wrap => DeleteCategoryAsync(Deletion(seed.Snacks, Choice.Move, seed.Market), wrap));
        var other = DeleteCategoryAsync(Deletion(seed.Market, Choice.Delete, seed.Snacks));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        Assert.Null(await OutcomeAsync(other));

        Assert.Empty(await AllAsync<Category>());
        Assert.Empty(await TransactionsAsync());
    }

    [Fact]
    public async Task Race_DestinationCategoryDeletedBeforeTheMove_RefusesTheMove()
    {
        var seed = await SeedTwoCategoriesAsync();

        await using var parked = await ParkAsync(wrap => DeleteCategoryAsync(Deletion(seed.Market, Choice.Delete, seed.Snacks), wrap));
        var other = DeleteCategoryAsync(Deletion(seed.Snacks, Choice.Move, seed.Market));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        var refusal = Assert.IsType<AppException>(await OutcomeAsync(other));
        Assert.Equal(UnknownCategoryDestination, refusal.Message);

        Assert.Equal([seed.Snacks.Id], (await AllAsync<Category>()).Select(c => c.Id));
        Assert.Equal(Placement(seed.OfSnacks.Select(t => (t.Id, seed.Snacks.Id))), await CategoryPlacementAsync());
    }

    /// <summary>Which category each transaction is in.</summary>
    private async Task<List<(Guid, Guid)>> CategoryPlacementAsync() =>
        Placement((await TransactionsAsync()).Select(t => (t.Id, t.CategoryId)));

    private static List<(Guid, Guid)> CategoryPlacement(params IEnumerable<Transaction>[] groups) =>
        Placement(groups.SelectMany(g => g).Select(t => (t.Id, t.CategoryId)));

    /// <summary>"Lanches", "Mercado" and "Outra", the last with one transaction, ready to be moved into "Lanches".</summary>
    private async Task<(TwoCategories Seed, Category Third, Transaction Outsider)> SeedThreeCategoriesAsync()
    {
        var seed = await SeedTwoCategoriesAsync();
        var third = NewCategory("Outra");
        var outsider = NewTransaction(seed.Account, third, -7m);
        await SaveAsync(third, outsider);

        return (seed, third, outsider);
    }

    private static UpdateTransactionInput RecategorizationOf(Transaction transaction, Category category) =>
        new(transaction.Description.Value, Sent(transaction.Date), transaction.Value.Amount, category.Id, transaction.AccountId) { Id = transaction.Id };

    [Theory]
    [InlineData(false, Choice.Delete)]
    [InlineData(false, Choice.Move)]
    [InlineData(false, Choice.None)]
    [InlineData(true, Choice.Delete)]
    [InlineData(true, Choice.Move)]
    [InlineData(true, Choice.None)]
    public async Task Race_TransactionPutInTheCategoryDuringTheDeletion_FailsAndRecordsNothing(bool switching, Choice choice)
    {
        var (seed, third, outsider) = await SeedThreeCategoriesAsync();
        var category = seed.Snacks;
        if (choice == Choice.None)
        {
            category = NewCategory("Viagem");
            await SaveAsync(category);
        }

        await using var parked = await ParkAsync(wrap => DeleteCategoryAsync(Deletion(category, choice, seed.Market), wrap));
        var other = switching
            ? RunAsync<IUpdateTransactionUseCase>(u => u.Execute(RecategorizationOf(outsider, category)))
            : RunAsync<ICreateTransactionUseCase>(u => u.Execute(NewIn(seed.Account, category)));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        Assert.IsAssignableFrom<DbUpdateException>(await OutcomeAsync(other));

        var expected = choice switch
        {
            Choice.Delete => CategoryPlacement(seed.OfMarket, [outsider]),
            Choice.Move => Placement([.. seed.OfMarket.Concat(seed.OfSnacks).Select(t => (t.Id, seed.Market.Id)), (outsider.Id, third.Id)]),
            _ => CategoryPlacement(seed.OfMarket, seed.OfSnacks, [outsider])
        };
        Assert.Equal(expected, await CategoryPlacementAsync());
    }

    [Theory]
    [InlineData(false, Choice.Delete)]
    [InlineData(false, Choice.Move)]
    [InlineData(false, Choice.None)]
    [InlineData(true, Choice.Delete)]
    [InlineData(true, Choice.Move)]
    [InlineData(true, Choice.None)]
    public async Task Race_TransactionPutInTheCategoryBeforeTheDeletion_FollowsTheChoice(bool switching, Choice choice)
    {
        var (seed, third, outsider) = await SeedThreeCategoriesAsync();
        var category = seed.Snacks;
        Transaction[] ofCategory = seed.OfSnacks;
        if (choice == Choice.None)
        {
            category = NewCategory("Viagem");
            ofCategory = [];
            await SaveAsync(category);
        }

        await using var held = switching
            ? await HoldAsync<IUpdateTransactionUseCase>(u => u.Execute(RecategorizationOf(outsider, category)))
            : await HoldAsync<ICreateTransactionUseCase>(u => u.Execute(NewIn(seed.Account, category)));
        var deletion = DeleteCategoryAsync(Deletion(category, choice, seed.Market));
        await WaitUntilBlockedAsync(deletion);

        await held.CommitAsync();
        var outcome = await OutcomeAsync(deletion);

        var left = await TransactionsAsync();
        var arrived = switching ? outsider.Id : left.SingleOrDefault(t => t.Description.Value == "Nova")?.Id;
        List<(Guid, Guid)> others = [.. seed.OfMarket.Select(t => (t.Id, seed.Market.Id))];
        if (!switching)
            others.Add((outsider.Id, third.Id));
        if (choice == Choice.None)
            others.AddRange(seed.OfSnacks.Select(t => (t.Id, seed.Snacks.Id)));

        switch (choice)
        {
            case Choice.Delete:
                Assert.Null(outcome);
                Assert.Equal(Placement(others), await CategoryPlacementAsync());
                break;
            case Choice.Move:
                Assert.Null(outcome);
                Assert.Equal(Placement([.. others, .. ofCategory.Select(t => (t.Id, seed.Market.Id)), (arrived!.Value, seed.Market.Id)]), await CategoryPlacementAsync());
                break;
            default:
                Assert.Equal(CategoryHasTransactions, Assert.IsType<DomainException>(outcome).Message);
                Assert.Equal(Placement([.. others, (arrived!.Value, category.Id)]), await CategoryPlacementAsync());
                break;
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Race_TransactionPutInTheDestinationCategoryDuringTheDeletion_DoesNotWait(bool switching)
    {
        var (seed, _, outsider) = await SeedThreeCategoriesAsync();

        await using var parked = await ParkAsync(wrap => DeleteCategoryAsync(Deletion(seed.Snacks, Choice.Move, seed.Market), wrap));
        var other = switching
            ? RunAsync<IUpdateTransactionUseCase>(u => u.Execute(RecategorizationOf(outsider, seed.Market)))
            : RunAsync<ICreateTransactionUseCase>(u => u.Execute(NewIn(seed.Account, seed.Market)));

        Assert.Null(await OutcomeAsync(other));
        Assert.Null(await parked.ReleaseAsync());

        var left = await TransactionsAsync();
        Assert.Equal(switching ? 6 : 7, left.Count);
        Assert.Equal(6, left.Count(t => t.CategoryId == seed.Market.Id));
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task Race_TransactionLeavingTheCategoryDuringTheDeletion(Choice choice)
    {
        var (seed, third, outsider) = await SeedThreeCategoriesAsync();
        var leaving = seed.OfSnacks[0];

        await using var parked = await ParkAsync(wrap => DeleteCategoryAsync(Deletion(seed.Snacks, choice, seed.Market), wrap));
        var other = RunAsync<IUpdateTransactionUseCase>(u => u.Execute(RecategorizationOf(leaving, third)));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        var outcome = await OutcomeAsync(other);

        if (choice == Choice.Delete)
        {
            Assert.IsAssignableFrom<DbUpdateException>(outcome);
            Assert.Equal(CategoryPlacement(seed.OfMarket, [outsider]), await CategoryPlacementAsync());
        }
        else
        {
            Assert.Null(outcome);
            Assert.Equal(
                Placement([.. seed.OfMarket.Concat(seed.OfSnacks[1..]).Select(t => (t.Id, seed.Market.Id)), (leaving.Id, third.Id), (outsider.Id, third.Id)]),
                await CategoryPlacementAsync());
        }
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task Race_TransactionLeavingTheCategoryBeforeTheDeletion_StaysOutOfIt(Choice choice)
    {
        var (seed, third, outsider) = await SeedThreeCategoriesAsync();
        var leaving = seed.OfSnacks[0];

        await using var held = await HoldAsync<IUpdateTransactionUseCase>(u => u.Execute(RecategorizationOf(leaving, third)));
        var deletion = DeleteCategoryAsync(Deletion(seed.Snacks, choice, seed.Market));
        await WaitUntilBlockedAsync(deletion);

        await held.CommitAsync();
        Assert.Null(await OutcomeAsync(deletion));

        List<(Guid, Guid)> expected = [.. seed.OfMarket.Select(t => (t.Id, seed.Market.Id)), (leaving.Id, third.Id), (outsider.Id, third.Id)];
        if (choice == Choice.Move)
            expected.AddRange(seed.OfSnacks[1..].Select(t => (t.Id, seed.Market.Id)));
        Assert.Equal(Placement(expected), await CategoryPlacementAsync());
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task Race_TransactionDeletedDuringTheCategoryDeletion(Choice choice)
    {
        var seed = await SeedTwoCategoriesAsync();
        var removed = seed.OfSnacks[0];

        await using var parked = await ParkAsync(wrap => DeleteCategoryAsync(Deletion(seed.Snacks, choice, seed.Market), wrap));
        var other = RunAsync<IDeleteTransactionUseCase>(u => u.Execute(new DeleteTransactionInput(removed.Id)));
        await WaitUntilBlockedAsync(other);

        Assert.Null(await parked.ReleaseAsync());
        var outcome = await OutcomeAsync(other);

        if (choice == Choice.Delete)
        {
            Assert.IsAssignableFrom<DbUpdateException>(outcome);
            Assert.Equal(CategoryPlacement(seed.OfMarket), await CategoryPlacementAsync());
        }
        else
        {
            Assert.Null(outcome);
            Assert.Equal(Placement([.. seed.OfMarket.Concat(seed.OfSnacks[1..]).Select(t => (t.Id, seed.Market.Id))]), await CategoryPlacementAsync());
        }
    }

    [Theory]
    [InlineData(Choice.Delete)]
    [InlineData(Choice.Move)]
    public async Task Race_TransactionDeletedBeforeTheCategoryDeletion_BothCount(Choice choice)
    {
        var seed = await SeedTwoCategoriesAsync();
        var removed = seed.OfSnacks[0];

        await using var held = await HoldAsync<IDeleteTransactionUseCase>(u => u.Execute(new DeleteTransactionInput(removed.Id)));
        var deletion = DeleteCategoryAsync(Deletion(seed.Snacks, choice, seed.Market));
        await WaitUntilBlockedAsync(deletion);

        await held.CommitAsync();
        Assert.Null(await OutcomeAsync(deletion));

        List<(Guid, Guid)> expected = [.. seed.OfMarket.Select(t => (t.Id, seed.Market.Id))];
        if (choice == Choice.Move)
            expected.AddRange(seed.OfSnacks[1..].Select(t => (t.Id, seed.Market.Id)));
        Assert.Equal(Placement(expected), await CategoryPlacementAsync());
    }
}
