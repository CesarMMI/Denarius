using Denarius.Application.Exceptions;
using Denarius.Application.UseCases.Imports.Layouts.Create;
using Denarius.Domain.Entities;
using Denarius.Domain.Exceptions;
using Denarius.Domain.Repositories;
using Denarius.Domain.ValueObjects;
using NSubstitute;
using DomainImports = Denarius.Domain.Imports;

namespace Denarius.Application.Tests.UseCases.Imports.Layouts.Create;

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
        var input = ImportLayoutTestData.Input(reading: ImportLayoutTestData.Reading(separator: "\t", columnCount: 5, skippedLines: 3, hasHeader: true, invertSign: true));

        var output = await _useCase.Execute(input);

        Assert.NotEqual(Guid.Empty, output.Id);
        Assert.Equal("Extrato TXT", output.Name);
        Assert.Null(output.DefaultCategoryId);
        Assert.Null(output.DefaultAccountId);
        ImportLayoutTestData.AssertSameReading(input.Reading, output.Reading);
        await _layoutRepository.Received(1).AddAsync(Arg.Is<DomainImports.ImportLayout>(l => l.Id == output.Id && l.Name == "Extrato TXT"));
        await _unitOfWork.Received(1).SaveChangesAsync();
        await _categoryRepository.DidNotReceiveWithAnyArgs().GetByIdAsync(default);
        await _accountRepository.DidNotReceiveWithAnyArgs().GetByIdAsync(default);
    }

    [Fact]
    public async Task Execute_WithExistingDefaults_KeepsThem()
    {
        var category = new Category("Mercado", new Color("#FF0000"));
        var account = new Account("Banco", new Color("#0000FF"));
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        _accountRepository.GetByIdAsync(account.Id).Returns(account);

        var output = await _useCase.Execute(ImportLayoutTestData.Input(categoryId: category.Id, accountId: account.Id));

        Assert.Equal(category.Id, output.DefaultCategoryId);
        Assert.Equal(account.Id, output.DefaultAccountId);
        await _layoutRepository.Received(1).AddAsync(Arg.Is<DomainImports.ImportLayout>(l => l.DefaultCategoryId == category.Id && l.DefaultAccountId == account.Id));
    }

    [Fact]
    public async Task Execute_NameWithSurroundingSpaces_ReturnsItTrimmed()
    {
        var output = await _useCase.Execute(ImportLayoutTestData.Input(name: "  Extrato  "));

        Assert.Equal("Extrato", output.Name);
    }

    [Fact]
    public async Task Execute_CategoryNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(ImportLayoutTestData.Input(categoryId: Guid.NewGuid())));

        Assert.Equal("Categoria não encontrada.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(ImportLayoutTestData.Input(accountId: Guid.NewGuid())));

        Assert.Equal("Conta não encontrada.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyName_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(ImportLayoutTestData.Input(name: " ")));

        Assert.Equal("O nome do layout não pode ser vazio.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_WithoutTheOptionsOfTheFormat_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var input = ImportLayoutTestData.Input(reading: ImportLayoutTestData.Reading() with { DelimitedText = null });

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));

        Assert.Equal("As opções do texto delimitado são obrigatórias.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_InvalidDefinition_ThrowsDomainExceptionAndDoesNotPersist()
    {
        var input = ImportLayoutTestData.Input(reading: ImportLayoutTestData.Reading(skippedLines: 101));

        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));
        await _layoutRepository.DidNotReceiveWithAnyArgs().AddAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
