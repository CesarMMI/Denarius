using Denarius.Application.Accounts.Update;
using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;
using NSubstitute;

namespace Denarius.Application.Tests.Accounts.Update;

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
        var account = new Account(new Name("Carteira"), new Color("#FF0000"));
        _accountRepository.GetByIdAsync(account.Id).Returns(account);

        var output = await _useCase.Execute(new UpdateAccountInput("Banco", "#00ff00") { Id = account.Id });

        Assert.Equal(account.Id, output.Id);
        Assert.Equal("Banco", output.Name);
        Assert.Equal("#00FF00", output.Color);
        Assert.Equal("Banco", account.Name.Value);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _accountRepository.GetByIdAsync(id).Returns((Account?)null);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(new UpdateAccountInput("Banco", "#00FF00") { Id = id }));

        Assert.Equal("Conta não encontrada.", exception.Message);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyName_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var account = new Account(new Name("Carteira"), new Color("#FF0000"));
        _accountRepository.GetByIdAsync(account.Id).Returns(account);

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(new UpdateAccountInput(" ", "#00FF00") { Id = account.Id }));
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Theory]
    [InlineData(null, "#00FF00", "O nome não pode ser vazio.")]
    [InlineData("Novo", null, "A cor não pode ser vazia.")]
    public async Task Execute_MissingNameOrColor_ThrowsAsAnEmptyOneAndDoesNotPersist(string? name, string? color, string message)
    {
        var account = new Account(new Name("Nome"), new Color("#FF0000"));
        _accountRepository.GetByIdAsync(account.Id).Returns(account);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(new UpdateAccountInput(name!, color!) { Id = account.Id }));

        Assert.Equal(message, exception.Message);
        Assert.Equal("Nome", account.Name.Value);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
