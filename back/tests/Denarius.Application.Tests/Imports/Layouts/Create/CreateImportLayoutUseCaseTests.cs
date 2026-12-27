using Denarius.Application.Imports.Layouts.Create;
using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using NSubstitute;
using DomainImports = Denarius.Domain.Imports;

namespace Denarius.Application.Tests.Imports.Layouts.Create;

public class CreateImportLayoutUseCaseTests
{
    private readonly IImportLayoutRepository _layoutRepository = Substitute.For<IImportLayoutRepository>();
    private readonly ICategoryRepository _categoryRepository = Substitute.For<ICategoryRepository>();
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly ICreateImportLayoutUseCase _useCase;

    public CreateImportLayoutUseCaseTests()
    {
        _useCase = new CreateImportLayoutUseCase(_layoutRepository, _categoryRepository, _accountRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_WithoutDefaults_PersistsAndReturnsWhatWasSent()
    {
        var input = ImportLayoutTestData.CreateInput(reading: ImportLayoutTestData.Reading(separator: "\t", columnCount: 5, skippedLines: 3, hasHeader: true, invertSign: true));

        var output = await _useCase.Execute(input);

        Assert.NotEqual(Guid.Empty, output.Id);
        Assert.Equal("Extrato TXT", output.Name);
        Assert.Null(output.DefaultCategoryId);
        Assert.Null(output.DefaultAccountId);
        ImportLayoutTestData.AssertSameReading(input.Reading, output.Reading);
        await _layoutRepository.Received(1).AddAsync(Arg.Is<DomainImports.ImportLayout>(l => l.Id == output.Id && l.Name.Value == "Extrato TXT"));
        await _unitOfWork.Received(1).SaveChangesAsync();
        await _categoryRepository.DidNotReceiveWithAnyArgs().ExistsAsync(default);
        await _accountRepository.DidNotReceiveWithAnyArgs().ExistsAsync(default);
    }

    [Fact]
    public async Task Execute_WithExistingDefaults_KeepsThem()
    {
        var category = new Category(new Name("Mercado"), new Color("#FF0000"));
        var account = new Account(new Name("Banco"), new Color("#0000FF"));
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        _accountRepository.ExistsAsync(account.Id).Returns(true);

        var output = await _useCase.Execute(ImportLayoutTestData.CreateInput(categoryId: category.Id, accountId: account.Id));

        Assert.Equal(category.Id, output.DefaultCategoryId);
        Assert.Equal(account.Id, output.DefaultAccountId);
        await _layoutRepository.Received(1).AddAsync(Arg.Is<DomainImports.ImportLayout>(l => l.DefaultCategoryId == category.Id && l.DefaultAccountId == account.Id));
    }

    [Fact]
    public async Task Execute_NameWithSurroundingSpaces_ReturnsItTrimmed()
    {
        var output = await _useCase.Execute(ImportLayoutTestData.CreateInput(name: "  Extrato  "));

        Assert.Equal("Extrato", output.Name);
    }

    [Fact]
    public async Task Execute_CategoryNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(ImportLayoutTestData.CreateInput(categoryId: Guid.NewGuid())));

        Assert.Equal("Categoria não encontrada.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(ImportLayoutTestData.CreateInput(accountId: Guid.NewGuid())));

        Assert.Equal("Conta não encontrada.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyName_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(ImportLayoutTestData.CreateInput(name: " ")));

        Assert.Equal("O nome não pode ser vazio.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_WithoutTheOptionsOfTheFormat_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var input = ImportLayoutTestData.CreateInput(reading: ImportLayoutTestData.Reading() with { DelimitedText = null });

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));

        Assert.Equal("As opções do texto delimitado são obrigatórias.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_InvalidDefinition_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var input = ImportLayoutTestData.CreateInput(reading: ImportLayoutTestData.Reading(skippedLines: 101));

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyDefaultIds_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        // The layout has no rule for an empty id: let through, it would only fail in the foreign key.
        await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(ImportLayoutTestData.CreateInput(categoryId: Guid.Empty)));
        await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(ImportLayoutTestData.CreateInput(accountId: Guid.Empty)));

        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_MissingName_ThrowsAsAnEmptyOneAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(ImportLayoutTestData.CreateInput() with { Name = null! }));

        Assert.Equal("O nome não pode ser vazio.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    // The definition is checked before the name, so it is the reason given when both are missing.
    [Fact]
    public async Task Execute_MissingReadingAndName_ThrowsTheReasonOfTheReadingAndDoesNotPersist()
    {
        var input = ImportLayoutTestData.CreateInput() with { Name = null!, Reading = null! };

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));

        Assert.Equal("A definição da leitura é obrigatória.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_MissingReadingWithAnUnknownCategory_ThrowsNotFoundException()
    {
        var input = ImportLayoutTestData.CreateInput(categoryId: Guid.NewGuid()) with { Reading = null! };

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input));

        Assert.Equal("Categoria não encontrada.", exception.Message);
    }
}
