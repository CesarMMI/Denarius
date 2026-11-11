using Denarius.Application.Exceptions;
using Denarius.Application.UseCases.Accounts.Delete;
using Denarius.Domain.Entities;
using Denarius.Domain.Exceptions;
using Denarius.Domain.Repositories;
using Denarius.Domain.ValueObjects;
using NSubstitute;

namespace Denarius.Application.Tests.UseCases.Accounts.Delete;

public class DeleteAccountUseCaseTests
{
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IDeleteAccountUseCase _useCase;
    private readonly Account _account = new("Carteira", new Color("#FF0000"));

    public DeleteAccountUseCaseTests()
    {
        _accountRepository.GetByIdAsync(_account.Id).Returns(_account);
        _useCase = new DeleteAccountUseCase(_accountRepository, _transactionRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_AccountWithoutTransactions_DeletesAndPersists()
    {
        _transactionRepository.ExistsByAccountIdAsync(_account.Id).Returns(false);

        await _useCase.Execute(_account.Id);

        await _accountRepository.Received(1).DeleteAsync(_account);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountWithTransactions_ThrowsDomainExceptionAndDoesNotPersist()
    {
        _transactionRepository.ExistsByAccountIdAsync(_account.Id).Returns(true);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(_account.Id));

        Assert.Equal("Não é possível excluir uma conta que possui transações associadas.", exception.Message);
        await _accountRepository.DidNotReceive().DeleteAsync(Arg.Any<Account>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _accountRepository.GetByIdAsync(id).Returns((Account?)null);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(id));

        Assert.Equal("Conta não encontrada.", exception.Message);
        await _accountRepository.DidNotReceive().DeleteAsync(Arg.Any<Account>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
