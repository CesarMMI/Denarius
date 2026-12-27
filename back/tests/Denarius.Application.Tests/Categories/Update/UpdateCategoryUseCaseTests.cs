using Denarius.Application.Categories.Update;
using Denarius.Application.Shared;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using NSubstitute;

namespace Denarius.Application.Tests.Categories.Update;

public class UpdateCategoryUseCaseTests
{
    private readonly ICategoryRepository _categoryRepository = Substitute.For<ICategoryRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IUpdateCategoryUseCase _useCase;

    public UpdateCategoryUseCaseTests()
    {
        _useCase = new UpdateCategoryUseCase(_categoryRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_ValidInput_PersistsCategoryAndReturnsOutput()
    {
        var category = new Category(new Name("Lazer"), new Color("#FF0000"));
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        var input = new UpdateCategoryInput("Transporte", "#00FF00");

        var output = await _useCase.Execute(input with { Id = category.Id });

        Assert.Equal(category.Id, output.Id);
        Assert.Equal("Transporte", output.Name);
        Assert.Equal("#00FF00", output.Color);
        Assert.Equal("Transporte", category.Name.Value);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_CategoryNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _categoryRepository.GetByIdAsync(id).Returns((Category?)null);
        var input = new UpdateCategoryInput("Transporte", "#00FF00");

        await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input with { Id = id }));
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_InvalidColor_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var category = new Category(new Name("Lazer"), new Color("#FF0000"));
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        var input = new UpdateCategoryInput("Transporte", "not-a-color");

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input with { Id = category.Id }));
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyName_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var category = new Category(new Name("Lazer"), new Color("#FF0000"));
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        var input = new UpdateCategoryInput("", "#00FF00");

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input with { Id = category.Id }));
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Theory]
    [InlineData(null, "#00FF00", "O nome não pode ser vazio.")]
    [InlineData("Novo", null, "A cor não pode ser vazia.")]
    public async Task Execute_MissingNameOrColor_ThrowsAsAnEmptyOneAndDoesNotPersist(string? name, string? color, string message)
    {
        var category = new Category(new Name("Nome"), new Color("#FF0000"));
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(new UpdateCategoryInput(name!, color!) { Id = category.Id }));

        Assert.Equal(message, exception.Message);
        Assert.Equal("Nome", category.Name.Value);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
