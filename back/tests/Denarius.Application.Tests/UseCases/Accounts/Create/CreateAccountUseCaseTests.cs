using Denarius.Application.IO.Accounts;
using Denarius.Application.UseCases.Accounts.Create;
using Denarius.Domain.Entities;
using Denarius.Domain.Exceptions;
using Denarius.Domain.Repositories;
using NSubstitute;

namespace Denarius.Application.Tests.UseCases.Accounts.Create;

public class CreateAccountUseCaseTests
{
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly ICreateAccountUseCase _useCase;

    public CreateAccountUseCaseTests()
    {
        _useCase = new CreateAccountUseCase(_accountRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_ValidInput_PersistsAccountWithZeroBalances()
    {
        var output = await _useCase.Execute(new CreateAccountInput("  Carteira  ", "#0f0"));

        Assert.NotEqual(Guid.Empty, output.Id);
        Assert.Equal("Carteira", output.Name);
        Assert.Equal("#00FF00", output.Color);
        Assert.Equal(0m, output.Balance);
        Assert.Equal(0m, output.MonthBalance);
        Assert.Equal(0m, output.CurrentBalance);
        Assert.True(output.CanDelete);
        await _accountRepository.Received(1).AddAsync(Arg.Is<Account>(a => a.Id == output.Id && a.Name == "Carteira"));
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Theory]
    [InlineData("", "#FF0000")]
    [InlineData("Carteira", "vermelho")]
    public async Task Execute_InvalidNameOrColor_ThrowsDomainExceptionAndDoesNotPersist(string name, string color)
    {
        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(new CreateAccountInput(name, color)));
        await _accountRepository.DidNotReceive().AddAsync(Arg.Any<Account>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
