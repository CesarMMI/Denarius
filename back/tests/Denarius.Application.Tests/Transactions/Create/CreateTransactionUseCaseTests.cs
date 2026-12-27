using Denarius.Application.Shared;
using Denarius.Application.Transactions.Create;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using NSubstitute;

namespace Denarius.Application.Tests.Transactions.Create;

public class CreateTransactionUseCaseTests
{
    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly ICategoryRepository _categoryRepository = Substitute.For<ICategoryRepository>();
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly ICreateTransactionUseCase _useCase;

    public CreateTransactionUseCaseTests()
    {
        _accountRepository.ExistsAsync(_account.Id).Returns(true);
        _useCase = new CreateTransactionUseCase(_transactionRepository, _categoryRepository, _accountRepository, _unitOfWork);
    }

    private static Category ValidCategory => new(new Name("Mercado"), new Color("#FF0000"));
    private readonly Account _account = new(new Name("Carteira"), new Color("#00FF00"));

    [Fact]
    public async Task Execute_ValidInput_PersistsTransactionAndReturnsOutput()
    {
        var category = ValidCategory;
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var date = new DateTime(2026, 9, 15, 10, 30, 0, DateTimeKind.Utc);
        var input = new CreateTransactionInput("Compras", date, 150.75m, category.Id, _account.Id);

        var output = await _useCase.Execute(input);

        Assert.Equal("Compras", output.Description);
        Assert.Equal(new DateOnly(2026, 9, 15), output.Date);
        Assert.Equal(150.75m, output.Value);
        Assert.Equal(category.Id, output.CategoryId);
        await _transactionRepository.Received(1).AddAsync(Arg.Is<Transaction>(t => t.CategoryId == category.Id && t.Value.Amount == 150.75m));
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Theory]
    [MemberData(nameof(TransactionDates.Accepted), MemberType = typeof(TransactionDates))]
    public async Task Execute_AnyWayOfWritingTheDate_RegistersTheDayAsWritten(string date, string day)
    {
        var category = ValidCategory;
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new CreateTransactionInput("Compras", TransactionDates.Written(date), 150.75m, category.Id, _account.Id);

        var output = await _useCase.Execute(input);

        var expected = TransactionDates.Day(day);
        Assert.Equal(expected, output.Date);
        await _transactionRepository.Received(1).AddAsync(Arg.Is<Transaction>(t => t.Date == expected));
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Theory]
    [MemberData(nameof(TransactionDates.Missing), MemberType = typeof(TransactionDates))]
    public async Task Execute_FirstDayOfTheCalendar_ThrowsAsAMissingDateAndDoesNotPersist(string date)
    {
        var category = ValidCategory;
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new CreateTransactionInput("Compras", TransactionDates.Written(date), 150.75m, category.Id, _account.Id);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));

        Assert.Equal("A data da transação é obrigatória.", exception.Message);
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_CategoryNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var categoryId = Guid.NewGuid();
        _categoryRepository.ExistsAsync(categoryId).Returns(false);
        var input = new CreateTransactionInput("Compras", DateTime.UtcNow, 150.75m, categoryId, _account.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input));
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_ZeroValue_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var category = ValidCategory;
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new CreateTransactionInput("Compras", DateTime.UtcNow, 0m, category.Id, _account.Id);

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_ValidInput_PersistsTransactionInTheAccount()
    {
        var category = ValidCategory;
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new CreateTransactionInput("Compras", DateTime.UtcNow, 150.75m, category.Id, _account.Id);

        var output = await _useCase.Execute(input);

        Assert.Equal(_account.Id, output.AccountId);
        await _transactionRepository.Received(1).AddAsync(Arg.Is<Transaction>(t => t.AccountId == _account.Id));
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var category = ValidCategory;
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var accountId = Guid.NewGuid();
        _accountRepository.ExistsAsync(accountId).Returns(false);
        var input = new CreateTransactionInput("Compras", DateTime.UtcNow, 150.75m, category.Id, accountId);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input));
        Assert.Equal("Conta não encontrada.", exception.Message);
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyAccountId_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var category = ValidCategory;
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new CreateTransactionInput("Compras", DateTime.UtcNow, 150.75m, category.Id, Guid.Empty);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));
        Assert.Equal("A conta da transação é obrigatória.", exception.Message);
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyCategoryId_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var input = new CreateTransactionInput("Compras", DateTime.UtcNow, 150.75m, Guid.Empty, _account.Id);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));
        Assert.Equal("A categoria da transação é obrigatória.", exception.Message);
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Theory]
    [MemberData(nameof(TransactionDescriptions.Missing), MemberType = typeof(TransactionDescriptions))]
    public async Task Execute_WithoutDescription_ThrowsDomainExceptionAndDoesNotPersist(string? description)
    {
        var category = ValidCategory;
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new CreateTransactionInput(description!, DateTime.UtcNow, 150.75m, category.Id, _account.Id);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));

        Assert.Equal(TransactionDescriptions.RequiredMessage, exception.Message);
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_MissingDescription_ThrowsAsAnEmptyOneAndDoesNotPersist()
    {
        var category = ValidCategory;
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var input = new CreateTransactionInput(null!, new DateTime(2026, 9, 15), 150.75m, category.Id, _account.Id);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));

        Assert.Equal(Description.RequiredMessage, exception.Message);
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
