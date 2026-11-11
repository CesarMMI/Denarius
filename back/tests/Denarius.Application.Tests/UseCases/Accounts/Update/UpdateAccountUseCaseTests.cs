using Denarius.Application.Exceptions;
using Denarius.Application.IO.Accounts;
using Denarius.Application.UseCases.Accounts.Update;
using Denarius.Domain.Entities;
using Denarius.Domain.Exceptions;
using Denarius.Domain.Repositories;
using Denarius.Domain.ValueObjects;
using NSubstitute;

namespace Denarius.Application.Tests.UseCases.Accounts.Update;

public class UpdateAccountUseCaseTests
{
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IUpdateAccountUseCase _useCase;

    public UpdateAccountUseCaseTests()
    {
        _useCase = new UpdateAccountUseCase(_accountRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_ValidInput_UpdatesNameAndColorAndPersists()
    {
        var account = new Account("Carteira", new Color("#FF0000"));
        _accountRepository.GetByIdAsync(account.Id).Returns(account);

        var output = await _useCase.Execute((account.Id, new UpdateAccountInput("Banco", "#00ff00")));

        Assert.Equal(account.Id, output.Id);
        Assert.Equal("Banco", output.Name);
        Assert.Equal("#00FF00", output.Color);
        await _accountRepository.Received(1).UpdateAsync(Arg.Is<Account>(a => a.Id == account.Id && a.Name == "Banco"));
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _accountRepository.GetByIdAsync(id).Returns((Account?)null);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute((id, new UpdateAccountInput("Banco", "#00FF00"))));

        Assert.Equal("Conta não encontrada.", exception.Message);
        await _accountRepository.DidNotReceive().UpdateAsync(Arg.Any<Account>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyName_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var account = new Account("Carteira", new Color("#FF0000"));
        _accountRepository.GetByIdAsync(account.Id).Returns(account);

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute((account.Id, new UpdateAccountInput(" ", "#00FF00"))));
        await _accountRepository.DidNotReceive().UpdateAsync(Arg.Any<Account>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
