using Denarius.Application.Exceptions;
using Denarius.Application.IO.Transactions;
using Denarius.Application.UseCases.Transactions.Create;
using Denarius.Domain.Entities;
using Denarius.Domain.Exceptions;
using Denarius.Domain.Repositories;
using Denarius.Domain.ValueObjects;
using NSubstitute;

namespace Denarius.Application.Tests.UseCases.Transactions.Create;

public class CreateTransactionUseCaseTests
{
    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly ICategoryRepository _categoryRepository = Substitute.For<ICategoryRepository>();
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly ICreateTransactionUseCase _useCase;

    public CreateTransactionUseCaseTests()
    {
        _accountRepository.GetByIdAsync(_account.Id).Returns(_account);
        _useCase = new CreateTransactionUseCase(_transactionRepository, _categoryRepository, _accountRepository, _unitOfWork);
    }

    private static Category ValidCategory => new("Mercado", new Color("#FF0000"));
    private readonly Account _account = new("Carteira", new Color("#00FF00"));

    [Fact]
    public async Task Execute_ValidInput_PersistsTransactionAndReturnsOutput()
    {
        var category = ValidCategory;
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        var date = DateTime.UtcNow;
        var input = new CreateTransactionInput("Compras", date, 150.75m, category.Id, _account.Id);

        var output = await _useCase.Execute(input);

        Assert.Equal("Compras", output.Description);
        Assert.Equal(date, output.Date);
        Assert.Equal(150.75m, output.Value);
        Assert.Equal(category.Id, output.CategoryId);
        await _transactionRepository.Received(1).AddAsync(Arg.Is<Transaction>(t => t.CategoryId == category.Id && t.Value == 150.75m));
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_DateWithOffset_RegistersTheDayAndTimeAsWrittenInUtc()
    {
        var category = ValidCategory;
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        var input = new CreateTransactionInput("Compras", new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.FromHours(3)), 150.75m, category.Id, _account.Id);

        var output = await _useCase.Execute(input);

        Assert.Equal(new DateTime(2026, 1, 1), output.Date);
        await _transactionRepository.Received(1).AddAsync(Arg.Is<Transaction>(t => t.Date == new DateTime(2026, 1, 1) && t.Date.Kind == DateTimeKind.Utc));
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_CategoryNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var categoryId = Guid.NewGuid();
        _categoryRepository.GetByIdAsync(categoryId).Returns((Category?)null);
        var input = new CreateTransactionInput("Compras", DateTime.UtcNow, 150.75m, categoryId, _account.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input));
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_ZeroValue_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var category = ValidCategory;
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        var input = new CreateTransactionInput("Compras", DateTime.UtcNow, 0m, category.Id, _account.Id);

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_ValidInput_PersistsTransactionInTheAccount()
    {
        var category = ValidCategory;
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        var input = new CreateTransactionInput("Compras", DateTime.UtcNow, 150.75m, category.Id, _account.Id);

        var output = await _useCase.Execute(input);

        Assert.Equal(_account.Id, output.AccountId);
        await _transactionRepository.Received(1).AddAsync(Arg.Is<Transaction>(t => t.AccountId == _account.Id));
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var category = ValidCategory;
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        var accountId = Guid.NewGuid();
        _accountRepository.GetByIdAsync(accountId).Returns((Account?)null);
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
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        var input = new CreateTransactionInput("Compras", DateTime.UtcNow, 150.75m, category.Id, Guid.Empty);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));
        Assert.Equal("A conta da transação é obrigatória.", exception.Message);
        await _transactionRepository.DidNotReceive().AddAsync(Arg.Any<Transaction>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
