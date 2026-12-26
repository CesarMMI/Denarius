using Denarius.Application.Categories.Delete;
using Denarius.Application.Shared;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using NSubstitute;

namespace Denarius.Application.Tests.Categories.Delete;

public class DeleteCategoryUseCaseTests
{
    private readonly ICategoryRepository _categoryRepository = Substitute.For<ICategoryRepository>();
    private readonly ITransactionRepository _transactionRepository = Substitute.For<ITransactionRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IDeleteCategoryUseCase _useCase;
    private readonly Category _category = new(new Name("Lazer"), new Color("#FF0000"));
    private readonly Guid _destinationId = Guid.NewGuid();
    private bool _inTransaction;

    public DeleteCategoryUseCaseTests()
    {
        _categoryRepository.GetByIdAsync(_category.Id).Returns(_category);
        _categoryRepository.ExistsAsync(_destinationId).Returns(true);
        _unitOfWork.ExecuteInTransactionAsync(Arg.Any<Func<Task>>()).Returns(async call =>
        {
            _inTransaction = true;
            await call.Arg<Func<Task>>()();
            _inTransaction = false;
        });
        _useCase = new DeleteCategoryUseCase(_categoryRepository, _transactionRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_ExistingCategory_DeletesAndPersists()
    {
        _transactionRepository.ExistsByCategoryIdAsync(_category.Id).Returns(false);

        await _useCase.Execute(new DeleteCategoryInput(_category.Id));

        await _categoryRepository.Received(1).DeleteAsync(_category);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_CategoryNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _categoryRepository.GetByIdAsync(id).Returns((Category?)null);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(new DeleteCategoryInput(id)));

        Assert.Equal("Categoria não encontrada.", exception.Message);
        await _categoryRepository.DidNotReceive().DeleteAsync(Arg.Any<Category>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_CategoryHasTransactions_ThrowsDomainExceptionAndDoesNotPersist()
    {
        _transactionRepository.ExistsByCategoryIdAsync(_category.Id).Returns(true);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(new DeleteCategoryInput(_category.Id)));

        Assert.Equal("Não é possível excluir uma categoria que possui transações associadas.", exception.Message);
        await _categoryRepository.DidNotReceive().DeleteAsync(Arg.Any<Category>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Execute_DeletingTheTransactions_DeletesThemBeforeTheCategory(bool hasTransactions)
    {
        _transactionRepository.ExistsByCategoryIdAsync(_category.Id).Returns(hasTransactions);

        await _useCase.Execute(new DeleteCategoryInput(_category.Id, DeleteTransactions: true));

        Received.InOrder(() =>
        {
            _categoryRepository.LockForDeletionAsync(_category.Id, null);
            _categoryRepository.GetByIdAsync(_category.Id);
            _transactionRepository.DeleteByCategoryIdAsync(_category.Id);
            _categoryRepository.DeleteAsync(_category);
            _unitOfWork.SaveChangesAsync();
        });
        await _transactionRepository.DidNotReceive().MoveToCategoryAsync(Arg.Any<Guid>(), Arg.Any<Guid>());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Execute_MovingTheTransactions_MovesThemBeforeDeletingTheCategory(bool hasTransactions)
    {
        _transactionRepository.ExistsByCategoryIdAsync(_category.Id).Returns(hasTransactions);

        await _useCase.Execute(new DeleteCategoryInput(_category.Id, MoveTransactionsTo: _destinationId));

        Received.InOrder(() =>
        {
            _categoryRepository.LockForDeletionAsync(_category.Id, _destinationId);
            _categoryRepository.GetByIdAsync(_category.Id);
            _categoryRepository.ExistsAsync(_destinationId);
            _transactionRepository.MoveToCategoryAsync(_category.Id, _destinationId);
            _categoryRepository.DeleteAsync(_category);
            _unitOfWork.SaveChangesAsync();
        });
        await _transactionRepository.DidNotReceive().DeleteByCategoryIdAsync(Arg.Any<Guid>());
    }

    [Theory]
    [InlineData("none", "lock,read,transactions,delete,save")]
    [InlineData("delete", "lock,read,remove,delete,save")]
    [InlineData("move", "lock,read,destination,move,delete,save")]
    public async Task Execute_AnyChoice_ReadsAndWritesOnlyInsideTheDatabaseTransaction(string choice, string expected)
    {
        var calls = new List<string>();
        void Record(string call) => calls.Add(_inTransaction ? call : $"{call} outside the transaction");

        _categoryRepository.When(r => r.LockForDeletionAsync(Arg.Any<Guid>(), Arg.Any<Guid?>())).Do(_ => Record("lock"));
        _categoryRepository.When(r => r.GetByIdAsync(Arg.Any<Guid>())).Do(_ => Record("read"));
        _categoryRepository.When(r => r.ExistsAsync(Arg.Any<Guid>())).Do(_ => Record("destination"));
        _transactionRepository.When(r => r.ExistsByCategoryIdAsync(Arg.Any<Guid>())).Do(_ => Record("transactions"));
        _transactionRepository.When(r => r.DeleteByCategoryIdAsync(Arg.Any<Guid>())).Do(_ => Record("remove"));
        _transactionRepository.When(r => r.MoveToCategoryAsync(Arg.Any<Guid>(), Arg.Any<Guid>())).Do(_ => Record("move"));
        _categoryRepository.When(r => r.DeleteAsync(Arg.Any<Category>())).Do(_ => Record("delete"));
        _unitOfWork.When(u => u.SaveChangesAsync()).Do(_ => Record("save"));

        await _useCase.Execute(new DeleteCategoryInput(_category.Id, choice == "delete", choice == "move" ? _destinationId : null));

        await _unitOfWork.Received(1).ExecuteInTransactionAsync(Arg.Any<Func<Task>>());
        Assert.Equal(expected.Split(','), calls);
    }

    [Theory]
    [InlineData("both", "Escolha só uma opção: excluir as transações ou movê-las.")]
    [InlineData("bothWithTheSameCategory", "Escolha só uma opção: excluir as transações ou movê-las.")]
    [InlineData("empty", "A categoria de destino é obrigatória.")]
    [InlineData("same", "A categoria de destino deve ser diferente da categoria excluída.")]
    public async Task Execute_InvalidChoice_ThrowsAppExceptionBeforeTheDatabaseTransaction(string choice, string message)
    {
        var input = choice switch
        {
            "both" => new DeleteCategoryInput(_category.Id, true, _destinationId),
            "bothWithTheSameCategory" => new DeleteCategoryInput(_category.Id, true, _category.Id),
            "empty" => new DeleteCategoryInput(_category.Id, MoveTransactionsTo: Guid.Empty),
            _ => new DeleteCategoryInput(_category.Id, MoveTransactionsTo: _category.Id)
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
        _transactionRepository.ExistsByCategoryIdAsync(_category.Id).Returns(hasTransactions);
        var unknown = Guid.NewGuid();

        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new DeleteCategoryInput(_category.Id, MoveTransactionsTo: unknown)));

        Assert.Equal("Categoria de destino não encontrada.", exception.Message);
        Received.InOrder(() =>
        {
            _categoryRepository.LockForDeletionAsync(_category.Id, unknown);
            _categoryRepository.GetByIdAsync(_category.Id);
            _categoryRepository.ExistsAsync(unknown);
        });
        await AssertNothingChangedAsync();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Execute_CategoryNotFoundWithAChoice_ThrowsNotFoundException(bool deleteTransactions)
    {
        var id = Guid.NewGuid();
        var input = new DeleteCategoryInput(id, deleteTransactions, deleteTransactions ? null : Guid.NewGuid());

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input));

        Assert.Equal("Categoria não encontrada.", exception.Message);
        await AssertNothingChangedAsync();
    }

    private async Task AssertNothingChangedAsync()
    {
        await _transactionRepository.DidNotReceive().DeleteByCategoryIdAsync(Arg.Any<Guid>());
        await _transactionRepository.DidNotReceive().MoveToCategoryAsync(Arg.Any<Guid>(), Arg.Any<Guid>());
        await _categoryRepository.DidNotReceive().DeleteAsync(Arg.Any<Category>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
