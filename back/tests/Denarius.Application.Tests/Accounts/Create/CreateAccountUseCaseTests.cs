using Denarius.Application.Accounts.Create;
using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;
using NSubstitute;

namespace Denarius.Application.Tests.Accounts.Create;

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
    public async Task Execute_ValidInput_PersistsAccountAndReturnsOutput()
    {
        var output = await _useCase.Execute(new CreateAccountInput("  Carteira  ", "#0f0"));

        Assert.NotEqual(Guid.Empty, output.Id);
        Assert.Equal("Carteira", output.Name);
        Assert.Equal("#00FF00", output.Color);
        await _accountRepository.Received(1).AddAsync(Arg.Is<Account>(a => a.Id == output.Id && a.Name.Value == "Carteira"));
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

    [Theory]
    [InlineData(null, "#FF0000", "O nome não pode ser vazio.")]
    [InlineData("Nome", null, "A cor não pode ser vazia.")]
    [InlineData(null, null, "O nome não pode ser vazio.")]
    public async Task Execute_MissingNameOrColor_ThrowsAsAnEmptyOneAndDoesNotPersist(string? name, string? color, string message)
    {
        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(new CreateAccountInput(name!, color!)));

        Assert.Equal(message, exception.Message);
        await _accountRepository.DidNotReceive().AddAsync(Arg.Any<Account>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
