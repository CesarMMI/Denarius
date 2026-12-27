using Denarius.Application.Categories.Create;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using NSubstitute;

namespace Denarius.Application.Tests.Categories.Create;

public class CreateCategoryUseCaseTests
{
    private readonly ICategoryRepository _categoryRepository = Substitute.For<ICategoryRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly ICreateCategoryUseCase _useCase;

    public CreateCategoryUseCaseTests()
    {
        _useCase = new CreateCategoryUseCase(_categoryRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_ValidInput_PersistsCategoryAndReturnsOutput()
    {
        var input = new CreateCategoryInput("Lazer", "#FF0000");

        var output = await _useCase.Execute(input);

        Assert.Equal("Lazer", output.Name);
        Assert.Equal("#FF0000", output.Color);
        await _categoryRepository.Received(1).AddAsync(Arg.Is<Category>(c => c.Name.Value == "Lazer"));
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_InvalidColor_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var input = new CreateCategoryInput("Lazer", "not-a-color");

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));
        await _categoryRepository.DidNotReceive().AddAsync(Arg.Any<Category>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyName_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var input = new CreateCategoryInput("", "#FF0000");

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));
        await _categoryRepository.DidNotReceive().AddAsync(Arg.Any<Category>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Theory]
    [InlineData(null, "#FF0000", "O nome não pode ser vazio.")]
    [InlineData("Nome", null, "A cor não pode ser vazia.")]
    [InlineData(null, null, "O nome não pode ser vazio.")]
    public async Task Execute_MissingNameOrColor_ThrowsAsAnEmptyOneAndDoesNotPersist(string? name, string? color, string message)
    {
        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(new CreateCategoryInput(name!, color!)));

        Assert.Equal(message, exception.Message);
        await _categoryRepository.DidNotReceive().AddAsync(Arg.Any<Category>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
