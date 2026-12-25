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

    public DeleteCategoryUseCaseTests()
    {
        _useCase = new DeleteCategoryUseCase(_categoryRepository, _transactionRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_ExistingCategory_DeletesAndPersists()
    {
        var category = new Category(new Name("Lazer"), new Color("#FF0000"));
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        _transactionRepository.ExistsByCategoryIdAsync(category.Id).Returns(false);

        await _useCase.Execute(new DeleteCategoryInput(category.Id));

        await _categoryRepository.Received(1).DeleteAsync(category);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_CategoryNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _categoryRepository.GetByIdAsync(id).Returns((Category?)null);

        await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(new DeleteCategoryInput(id)));
        await _categoryRepository.DidNotReceive().DeleteAsync(Arg.Any<Category>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_CategoryHasTransactions_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var category = new Category(new Name("Lazer"), new Color("#FF0000"));
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        _transactionRepository.ExistsByCategoryIdAsync(category.Id).Returns(true);

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(new DeleteCategoryInput(category.Id)));
        await _categoryRepository.DidNotReceive().DeleteAsync(Arg.Any<Category>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
