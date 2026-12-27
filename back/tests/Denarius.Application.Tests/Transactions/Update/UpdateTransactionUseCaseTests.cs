using Denarius.Application.Shared;
using Denarius.Application.Transactions.Update;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using NSubstitute;

namespace Denarius.Application.Tests.Transactions.Update;

public class UpdateTransactionUseCaseTests
{
    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly ICategoryRepository _categoryRepository = Substitute.For<ICategoryRepository>();
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IUpdateTransactionUseCase _useCase;

    public UpdateTransactionUseCaseTests()
    {
        _accountRepository.ExistsAsync(_account.Id).Returns(true);
        _useCase = new UpdateTransactionUseCase(_transactionRepository, _categoryRepository, _accountRepository, _unitOfWork);
    }

    private static readonly DateOnly Registered = new(2026, 9, 15);
    private static Category ValidCategory => new(new Name("Mercado"), new Color("#FF0000"));
    private readonly Account _account = new(new Name("Carteira"), new Color("#00FF00"));

    [Fact]
    public async Task Execute_ValidInput_PersistsTransactionAndReturnsOutput()
    {
        var category = ValidCategory;
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), category.Id, Guid.NewGuid());
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var newDate = new DateTime(2026, 9, 16, 10, 30, 0, DateTimeKind.Utc);
        var input = new UpdateTransactionInput("Farmácia", newDate, 42.5m, category.Id, _account.Id);

        var output = await _useCase.Execute(input with { Id = transaction.Id });

        Assert.Equal(transaction.Id, output.Id);
        Assert.Equal("Farmácia", output.Description);
        Assert.Equal(new DateOnly(2026, 9, 16), output.Date);
        Assert.Equal(42.5m, output.Value);
        Assert.Equal("Farmácia", transaction.Description.Value);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Theory]
    [MemberData(nameof(TransactionDates.Accepted), MemberType = typeof(TransactionDates))]
    public async Task Execute_AnyWayOfWritingTheDate_UpdatesToTheDayAsWritten(string date, string day)
    {
        var category = ValidCategory;
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), category.Id, _account.Id);
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new UpdateTransactionInput("Compras", TransactionDates.Written(date), 150.75m, category.Id, _account.Id);

        var output = await _useCase.Execute(input with { Id = transaction.Id });

        Assert.Equal(TransactionDates.Day(day), output.Date);
        Assert.Equal(TransactionDates.Day(day), transaction.Date);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Theory]
    [MemberData(nameof(TransactionDates.Missing), MemberType = typeof(TransactionDates))]
    public async Task Execute_FirstDayOfTheCalendar_ThrowsAsAMissingDateAndDoesNotPersist(string date)
    {
        var category = ValidCategory;
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), category.Id, _account.Id);
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new UpdateTransactionInput("Compras", TransactionDates.Written(date), 150.75m, category.Id, _account.Id);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input with { Id = transaction.Id }));

        Assert.Equal("A data da transação é obrigatória.", exception.Message);
        Assert.Equal(Registered, transaction.Date);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_TransactionNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _transactionRepository.GetByIdAsync(id).Returns((Transaction?)null);
        var input = new UpdateTransactionInput("Farmácia", DateTime.UtcNow, 42.5m, Guid.NewGuid(), _account.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input with { Id = id }));
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_CategoryNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), Guid.NewGuid(), Guid.NewGuid());
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        var newCategoryId = Guid.NewGuid();
        _categoryRepository.ExistsAsync(newCategoryId).Returns(false);
        var input = new UpdateTransactionInput("Farmácia", DateTime.UtcNow, 42.5m, newCategoryId, _account.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input with { Id = transaction.Id }));
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_ZeroValue_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var category = ValidCategory;
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), category.Id, Guid.NewGuid());
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new UpdateTransactionInput("Farmácia", DateTime.UtcNow, 0m, category.Id, _account.Id);

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input with { Id = transaction.Id }));
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_OtherAccount_MovesTransactionToThatAccount()
    {
        var category = ValidCategory;
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), category.Id, Guid.NewGuid());
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new UpdateTransactionInput("Compras", DateTime.UtcNow, 150.75m, category.Id, _account.Id);

        var output = await _useCase.Execute(input with { Id = transaction.Id });

        Assert.Equal(_account.Id, output.AccountId);
        Assert.Equal(_account.Id, transaction.AccountId);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var category = ValidCategory;
        var accountId = Guid.NewGuid();
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), category.Id, _account.Id);
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        _accountRepository.ExistsAsync(accountId).Returns(false);
        var input = new UpdateTransactionInput("Compras", DateTime.UtcNow, 150.75m, category.Id, accountId);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input with { Id = transaction.Id }));
        Assert.Equal("Conta não encontrada.", exception.Message);
        Assert.Equal(_account.Id, transaction.AccountId);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyAccountId_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var category = ValidCategory;
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), category.Id, _account.Id);
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new UpdateTransactionInput("Compras", DateTime.UtcNow, 150.75m, category.Id, Guid.Empty);

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input with { Id = transaction.Id }));
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyCategoryId_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var categoryId = Guid.NewGuid();
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), categoryId, _account.Id);
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        var input = new UpdateTransactionInput("Compras", DateTime.UtcNow, 150.75m, Guid.Empty, _account.Id);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input with { Id = transaction.Id }));
        Assert.Equal("A categoria da transação é obrigatória.", exception.Message);
        Assert.Equal(categoryId, transaction.CategoryId);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Theory]
    [MemberData(nameof(TransactionDescriptions.Missing), MemberType = typeof(TransactionDescriptions))]
    public async Task Execute_WithoutDescription_ThrowsDomainExceptionAndKeepsTheTransaction(string? description)
    {
        var category = ValidCategory;
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), category.Id, _account.Id);
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new UpdateTransactionInput(description!, DateTime.UtcNow, 42.5m, category.Id, _account.Id);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input with { Id = transaction.Id }));

        Assert.Equal(TransactionDescriptions.RequiredMessage, exception.Message);
        Assert.Equal("Compras", transaction.Description.Value);
        Assert.Equal(Registered, transaction.Date);
        Assert.Equal(150.75m, transaction.Value.Amount);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_MissingDescription_ThrowsAsAnEmptyOneAndDoesNotPersist()
    {
        var category = ValidCategory;
        var transaction = new Transaction(new Description("Compras"), Registered, new Money(150.75m), category.Id, _account.Id);
        _transactionRepository.GetByIdAsync(transaction.Id).Returns(transaction);
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new UpdateTransactionInput(null!, Registered.ToDateTime(TimeOnly.MinValue), 150.75m, category.Id, _account.Id);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input with { Id = transaction.Id }));

        Assert.Equal(Description.RequiredMessage, exception.Message);
        Assert.Equal("Compras", transaction.Description.Value);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
