using Denarius.Application.Accounts.Delete;
using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using NSubstitute;

namespace Denarius.Application.Tests.Accounts.Delete;

public class DeleteAccountUseCaseTests
{
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IDeleteAccountUseCase _useCase;
    private readonly Account _account = new(new Name("Carteira"), new Color("#FF0000"));
    private readonly Guid _destinationId = Guid.NewGuid();
    private bool _inTransaction;

    public DeleteAccountUseCaseTests()
    {
        _accountRepository.GetByIdAsync(_account.Id).Returns(_account);
        _accountRepository.ExistsAsync(_destinationId).Returns(true);
        _unitOfWork.ExecuteInTransactionAsync(Arg.Any<Func<Task>>()).Returns(async call =>
        {
            _inTransaction = true;
            await call.Arg<Func<Task>>()();
            _inTransaction = false;
        });
        _useCase = new DeleteAccountUseCase(_accountRepository, _transactionRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_AccountWithoutTransactions_DeletesAndPersists()
    {
        _transactionRepository.ExistsByAccountIdAsync(_account.Id).Returns(false);

        await _useCase.Execute(new DeleteAccountInput(_account.Id));

        await _accountRepository.Received(1).DeleteAsync(_account);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountWithTransactions_ThrowsDomainExceptionAndDoesNotPersist()
    {
        _transactionRepository.ExistsByAccountIdAsync(_account.Id).Returns(true);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(new DeleteAccountInput(_account.Id)));

        Assert.Equal("Não é possível excluir uma conta que possui transações associadas.", exception.Message);
        await _accountRepository.DidNotReceive().DeleteAsync(Arg.Any<Account>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _accountRepository.GetByIdAsync(id).Returns((Account?)null);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(new DeleteAccountInput(id)));

        Assert.Equal("Conta não encontrada.", exception.Message);
        await _accountRepository.DidNotReceive().DeleteAsync(Arg.Any<Account>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Execute_DeletingTheTransactions_DeletesThemBeforeTheAccount(bool hasTransactions)
    {
        _transactionRepository.ExistsByAccountIdAsync(_account.Id).Returns(hasTransactions);

        await _useCase.Execute(new DeleteAccountInput(_account.Id, DeleteTransactions: true));

        Received.InOrder(() =>
        {
            _accountRepository.LockForDeletionAsync(_account.Id, null);
            _accountRepository.GetByIdAsync(_account.Id);
            _transactionRepository.DeleteByAccountIdAsync(_account.Id);
            _accountRepository.DeleteAsync(_account);
            _unitOfWork.SaveChangesAsync();
        });
        await _transactionRepository.DidNotReceive().MoveToAccountAsync(Arg.Any<Guid>(), Arg.Any<Guid>());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Execute_MovingTheTransactions_MovesThemBeforeDeletingTheAccount(bool hasTransactions)
    {
        _transactionRepository.ExistsByAccountIdAsync(_account.Id).Returns(hasTransactions);

        await _useCase.Execute(new DeleteAccountInput(_account.Id, MoveTransactionsTo: _destinationId));

        Received.InOrder(() =>
        {
            _accountRepository.LockForDeletionAsync(_account.Id, _destinationId);
            _accountRepository.GetByIdAsync(_account.Id);
            _accountRepository.ExistsAsync(_destinationId);
            _transactionRepository.MoveToAccountAsync(_account.Id, _destinationId);
            _accountRepository.DeleteAsync(_account);
            _unitOfWork.SaveChangesAsync();
        });
        await _transactionRepository.DidNotReceive().DeleteByAccountIdAsync(Arg.Any<Guid>());
    }

    [Theory]
    [InlineData("none", "lock,read,transactions,delete,save")]
    [InlineData("delete", "lock,read,remove,delete,save")]
    [InlineData("move", "lock,read,destination,move,delete,save")]
    public async Task Execute_AnyChoice_ReadsAndWritesOnlyInsideTheDatabaseTransaction(string choice, string expected)
    {
        var calls = new List<string>();
        void Record(string call) => calls.Add(_inTransaction ? call : $"{call} outside the transaction");

        _accountRepository.When(r => r.LockForDeletionAsync(Arg.Any<Guid>(), Arg.Any<Guid?>())).Do(_ => Record("lock"));
        _accountRepository.When(r => r.GetByIdAsync(Arg.Any<Guid>())).Do(_ => Record("read"));
        _accountRepository.When(r => r.ExistsAsync(Arg.Any<Guid>())).Do(_ => Record("destination"));
        _transactionRepository.When(r => r.ExistsByAccountIdAsync(Arg.Any<Guid>())).Do(_ => Record("transactions"));
        _transactionRepository.When(r => r.DeleteByAccountIdAsync(Arg.Any<Guid>())).Do(_ => Record("remove"));
        _transactionRepository.When(r => r.MoveToAccountAsync(Arg.Any<Guid>(), Arg.Any<Guid>())).Do(_ => Record("move"));
        _accountRepository.When(r => r.DeleteAsync(Arg.Any<Account>())).Do(_ => Record("delete"));
        _unitOfWork.When(u => u.SaveChangesAsync()).Do(_ => Record("save"));

        await _useCase.Execute(new DeleteAccountInput(_account.Id, choice == "delete", choice == "move" ? _destinationId : null));

        await _unitOfWork.Received(1).ExecuteInTransactionAsync(Arg.Any<Func<Task>>());
        Assert.Equal(expected.Split(','), calls);
    }

    [Theory]
    [InlineData("both", "Escolha só uma opção: excluir as transações ou movê-las.")]
    [InlineData("bothWithTheSameAccount", "Escolha só uma opção: excluir as transações ou movê-las.")]
    [InlineData("empty", "A conta de destino é obrigatória.")]
    [InlineData("same", "A conta de destino deve ser diferente da conta excluída.")]
    public async Task Execute_InvalidChoice_ThrowsAppExceptionBeforeTheDatabaseTransaction(string choice, string message)
    {
        var input = choice switch
        {
            "both" => new DeleteAccountInput(_account.Id, true, _destinationId),
            "bothWithTheSameAccount" => new DeleteAccountInput(_account.Id, true, _account.Id),
            "empty" => new DeleteAccountInput(_account.Id, MoveTransactionsTo: Guid.Empty),
            _ => new DeleteAccountInput(_account.Id, MoveTransactionsTo: _account.Id)
        };

        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(input));

        Assert.Equal(message, exception.Message);
        await _unitOfWork.DidNotReceive().ExecuteInTransactionAsync(Arg.Any<Func<Task>>());
        await AssertNothingChangedAsync();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Execute_UnknownDestination_ThrowsAppExceptionAfterTheLockAndChangesNothing(bool hasTransactions)
    {
        _transactionRepository.ExistsByAccountIdAsync(_account.Id).Returns(hasTransactions);
        var unknown = Guid.NewGuid();

        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new DeleteAccountInput(_account.Id, MoveTransactionsTo: unknown)));

        Assert.Equal("Conta de destino não encontrada.", exception.Message);
        Received.InOrder(() =>
        {
            _accountRepository.LockForDeletionAsync(_account.Id, unknown);
            _accountRepository.GetByIdAsync(_account.Id);
            _accountRepository.ExistsAsync(unknown);
        });
        await AssertNothingChangedAsync();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Execute_AccountNotFoundWithAChoice_ThrowsNotFoundException(bool deleteTransactions)
    {
        var id = Guid.NewGuid();
        var input = new DeleteAccountInput(id, deleteTransactions, deleteTransactions ? null : Guid.NewGuid());

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input));

        Assert.Equal("Conta não encontrada.", exception.Message);
        await AssertNothingChangedAsync();
    }

    private async Task AssertNothingChangedAsync()
    {
        await _transactionRepository.DidNotReceive().DeleteByAccountIdAsync(Arg.Any<Guid>());
        await _transactionRepository.DidNotReceive().MoveToAccountAsync(Arg.Any<Guid>(), Arg.Any<Guid>());
        await _accountRepository.DidNotReceive().DeleteAsync(Arg.Any<Account>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
