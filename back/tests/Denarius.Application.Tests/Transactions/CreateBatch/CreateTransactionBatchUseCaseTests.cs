using Denarius.Application.Shared;
using Denarius.Application.Transactions;
using Denarius.Application.Transactions.Create;
using Denarius.Application.Transactions.CreateBatch;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using NSubstitute;

namespace Denarius.Application.Tests.Transactions.CreateBatch;

public class CreateTransactionBatchUseCaseTests
{
    private static readonly DateOnly Day = new(2026, 11, 5);
    private static readonly DateTimeOffset Date = new(2026, 11, 5, 0, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Now = new(2026, 12, 2, 13, 45, 10, TimeSpan.Zero);

    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly ICategoryRepository _categoryRepository = Substitute.For<ICategoryRepository>();
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly TimeProvider _timeProvider = Substitute.For<TimeProvider>();
    private readonly ICreateTransactionBatchUseCase _useCase;

    private readonly Guid _category = Guid.NewGuid();
    private readonly Guid _account = Guid.NewGuid();
    private readonly List<Transaction> _added = [];
    private readonly List<IReadOnlyCollection<Guid>> _categoriesAsked = [];
    private readonly List<IReadOnlyCollection<Guid>> _accountsAsked = [];

    public CreateTransactionBatchUseCaseTests()
    {
        // A sub-microsecond part that the creation times must drop.
        _timeProvider.GetUtcNow().Returns(Now.AddTicks(1_234_567));
        _categoryRepository.GetExistingIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>())
            .Returns(call => Existing(call.Arg<IReadOnlyCollection<Guid>>(), _category, _categoriesAsked));
        _accountRepository.GetExistingIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>())
            .Returns(call => Existing(call.Arg<IReadOnlyCollection<Guid>>(), _account, _accountsAsked));
        _transactionRepository.AddAsync(Arg.Do<Transaction>(_added.Add));
        _useCase = new CreateTransactionBatchUseCase(_transactionRepository, _categoryRepository, _accountRepository, _unitOfWork, _timeProvider);
    }

    private static Task<IReadOnlySet<Guid>> Existing(IReadOnlyCollection<Guid> asked, Guid existing, List<IReadOnlyCollection<Guid>> log)
    {
        log.Add(asked);
        return Task.FromResult<IReadOnlySet<Guid>>(asked.Where(id => id == existing).ToHashSet());
    }

    private CreateTransactionInput Item(string? description = "Padaria", decimal value = -12.50m, Guid? category = null, Guid? account = null) =>
        new(description!, Date, value, category ?? _category, account ?? _account);

    private static CreateTransactionBatchInput Batch(params CreateTransactionInput?[] items) => new(items);

    [Fact]
    public async Task Execute_ValidItems_AddsThemInOrderSavesOnceAndReturnsTheCount()
    {
        var input = Batch(Item("Padaria", -12.50m), Item("Salário", 1500m), Item("  Farmácia  ", -42.90m));

        var output = await _useCase.Execute(input);

        Assert.Equal(3, output.Created);
        Assert.Equal(
            [("Padaria", -12.50m), ("Salário", 1500m), ("Farmácia", -42.90m)],
            _added.Select(t => (t.Description.Value, t.Value.Amount)));
        Assert.All(_added, t =>
        {
            Assert.Equal(Day, t.Date);
            Assert.Equal(_category, t.CategoryId);
            Assert.Equal(_account, t.AccountId);
        });
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Theory]
    [MemberData(nameof(TransactionDates.Accepted), MemberType = typeof(TransactionDates))]
    public async Task Execute_AnyWayOfWritingTheDateOfAnItem_RegistersTheDayAsWritten(string date, string day)
    {
        var input = Batch(new CreateTransactionInput("Padaria", TransactionDates.Written(date), -12.50m, _category, _account));

        await _useCase.Execute(input);

        Assert.Equal(TransactionDates.Day(day), Assert.Single(_added).Date);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Theory]
    [MemberData(nameof(TransactionDates.Missing), MemberType = typeof(TransactionDates))]
    public async Task Execute_ItemOnTheFirstDayOfTheCalendar_IsRefusedAsAMissingDate(string date)
    {
        var input = Batch(Item(), new CreateTransactionInput("Padaria", TransactionDates.Written(date), -12.50m, _category, _account));

        var exception = await Assert.ThrowsAsync<BatchValidationException>(() => _useCase.Execute(input));

        Assert.Equal(["A data da transação é obrigatória."], exception.Errors["items[1]"]);
        Assert.Single(exception.Errors);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_ValidItems_RegistersThemOneMicrosecondApartFromNowInTheBatchOrder()
    {
        var input = Batch(Item("primeiro"), Item("segundo"), Item("terceiro"));

        await _useCase.Execute(input);

        var start = Now.UtcDateTime.AddTicks(1_234_560);
        Assert.Equal(
            [start, start.AddTicks(10), start.AddTicks(20)],
            _added.Select(t => t.CreatedAt));
        Assert.All(_added, t => Assert.Equal(t.CreatedAt, t.UpdatedAt));
    }

    [Fact]
    public async Task Execute_InvalidItems_ThrowsWithEveryInvalidItemAndPersistsNothing()
    {
        var input = Batch(
            Item(),
            Item(value: 0m),
            Item(),
            null,
            Item(new string('a', Description.MaxLength + 1)),
            Item(category: Guid.NewGuid()),
            Item(account: Guid.NewGuid()),
            Item(account: Guid.Empty));

        var exception = await Assert.ThrowsAsync<BatchValidationException>(() => _useCase.Execute(input));

        Assert.Equal("O lote tem itens inválidos.", exception.Message);
        Assert.Equal(new Dictionary<string, string[]>
        {
            ["items[1]"] = ["O valor da transação não pode ser zero."],
            ["items[3]"] = ["O item do lote é obrigatório."],
            ["items[4]"] = ["A descrição da transação não pode ter mais que 255 caracteres."],
            ["items[5]"] = ["Categoria não encontrada."],
            ["items[6]"] = ["Conta não encontrada."],
            ["items[7]"] = ["A conta da transação é obrigatória."]
        }, exception.Errors);
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Theory]
    [MemberData(nameof(TransactionDescriptions.Missing), MemberType = typeof(TransactionDescriptions))]
    public async Task Execute_ItemWithoutDescription_PointsItOutAndPersistsNothing(string? description)
    {
        var input = Batch(Item(), Item(description), Item());

        var exception = await Assert.ThrowsAsync<BatchValidationException>(() => _useCase.Execute(input));

        Assert.Equal([TransactionDescriptions.RequiredMessage], exception.Errors["items[1]"]);
        Assert.Single(exception.Errors);
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_ItemBreakingARuleWithUnknownCategoryAndAccount_ReportsEveryReason()
    {
        var input = Batch(Item(value: 0m, category: Guid.NewGuid(), account: Guid.NewGuid()));

        var exception = await Assert.ThrowsAsync<BatchValidationException>(() => _useCase.Execute(input));

        Assert.Equal(
            ["O valor da transação não pode ser zero.", "Categoria não encontrada.", "Conta não encontrada."],
            exception.Errors["items[0]"]);
    }

    [Fact]
    public async Task Execute_EmptyCategory_ReportsItAsMissingNotAsNotFound()
    {
        var input = Batch(Item(category: Guid.Empty));

        var exception = await Assert.ThrowsAsync<BatchValidationException>(() => _useCase.Execute(input));

        Assert.Equal(["A categoria da transação é obrigatória."], exception.Errors["items[0]"]);
    }

    [Fact]
    public async Task Execute_ChecksTheDistinctCategoriesAndAccountsOnceEach()
    {
        var otherCategory = Guid.NewGuid();
        var input = Batch(Item(), Item(category: otherCategory), Item(), Item(category: Guid.Empty));

        await Assert.ThrowsAsync<BatchValidationException>(() => _useCase.Execute(input));

        var categories = Assert.Single(_categoriesAsked);
        var accounts = Assert.Single(_accountsAsked);
        Assert.Equal(2, categories.Count);
        Assert.Equal(new HashSet<Guid> { _category, otherCategory }, categories.ToHashSet());
        Assert.Equal([_account], accounts);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(TransactionBatch.MaxItems + 1)]
    public async Task Execute_EmptyOrOverTheLimit_ThrowsAppExceptionAndPersistsNothing(int count)
    {
        var input = new CreateTransactionBatchInput(Enumerable.Range(0, count).Select(_ => (CreateTransactionInput?)Item()).ToList());

        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(input));

        Assert.Equal("O lote deve ter de 1 a 2.000 transações.", exception.Message);
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_WithoutItems_ThrowsAppException()
    {
        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new CreateTransactionBatchInput(null)));

        Assert.Equal("O lote deve ter de 1 a 2.000 transações.", exception.Message);
    }

    [Fact]
    public async Task Execute_TheMaximumNumberOfItems_RegistersThemAll()
    {
        var input = new CreateTransactionBatchInput(Enumerable.Range(0, TransactionBatch.MaxItems).Select(_ => (CreateTransactionInput?)Item()).ToList());

        var output = await _useCase.Execute(input);

        Assert.Equal(TransactionBatch.MaxItems, output.Created);
        Assert.Equal(TransactionBatch.MaxItems, _added.Count);
        Assert.Equal(TransactionBatch.MaxItems, _added.Select(t => t.CreatedAt).Distinct().Count());
    }

    [Fact]
    public async Task Execute_ItemsEqualToRegisteredTransactions_AreRegisteredWithoutLookingForThem()
    {
        var output = await _useCase.Execute(Batch(Item(), Item()));

        Assert.Equal(2, output.Created);
        await _transactionRepository.DidNotReceive().ListForDuplicateCheckAsync(
            Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<DateOnly>(), Arg.Any<DateOnly>(), Arg.Any<IReadOnlyCollection<decimal>>());
    }
}
