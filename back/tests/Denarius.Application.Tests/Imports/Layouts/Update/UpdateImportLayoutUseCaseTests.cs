using Denarius.Application.Imports.Layouts.Update;
using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using NSubstitute;
using DomainImports = Denarius.Domain.Imports;

namespace Denarius.Application.Tests.Imports.Layouts.Update;

public class UpdateImportLayoutUseCaseTests
{
    private readonly IImportLayoutRepository _layoutRepository = Substitute.For<IImportLayoutRepository>();
    private readonly ICategoryRepository _categoryRepository = Substitute.For<ICategoryRepository>();
    private readonly IAccountRepository _accountRepository = Substitute.For<IAccountRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IUpdateImportLayoutUseCase _useCase;
    private readonly DomainImports.DelimitedTextImportLayout _layout = ImportLayoutTestData.Layout(categoryId: Guid.NewGuid(), accountId: Guid.NewGuid());

    public UpdateImportLayoutUseCaseTests()
    {
        _layoutRepository.GetByIdAsync(_layout.Id).Returns(_layout);
        _useCase = new UpdateImportLayoutUseCase(_layoutRepository, _categoryRepository, _accountRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_ValidInput_ReplacesEverythingAndPersists()
    {
        var category = new Category(new Name("Mercado"), new Color("#FF0000"));
        _categoryRepository.ExistsAsync(category.Id).Returns(true);
        var reading = ImportLayoutTestData.Reading(separator: "|", columnCount: 3, skippedLines: 0, hasHeader: false, invertSign: true, fields:
        [
            new(2, Denarius.Application.Imports.ImportFieldDestination.Date, Denarius.Application.Imports.ImportDateFormat.MonthDayYear),
            new(1, Denarius.Application.Imports.ImportFieldDestination.Value, ValueFormat: Denarius.Application.Imports.ImportValueFormat.DotDecimal),
            new(3, Denarius.Application.Imports.ImportFieldDestination.Description)
        ]);

        var output = await _useCase.Execute(ImportLayoutTestData.UpdateInput(_layout.Id, "Novo", category.Id, null, reading));

        Assert.Equal(_layout.Id, output.Id);
        Assert.Equal("Novo", output.Name);
        Assert.Equal(category.Id, output.DefaultCategoryId);
        Assert.Null(output.DefaultAccountId);
        Assert.Equal("|", output.Reading.DelimitedText!.Separator);
        Assert.Equal(3, output.Reading.DelimitedText.ColumnCount);
        Assert.Equal(0, output.Reading.SkippedLines);
        Assert.False(output.Reading.HasHeader);
        Assert.True(output.Reading.InvertSign);
        Assert.Equal([1, 2, 3], output.Reading.Fields!.Select(f => f!.Position));
        Assert.Equal(3, _layout.Fields.Count);
        Assert.Null(_layout.DefaultAccountId);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_SameReadingAsSent_ReturnsItBack()
    {
        var input = ImportLayoutTestData.UpdateInput(_layout.Id);

        var output = await _useCase.Execute(input);

        ImportLayoutTestData.AssertSameReading(input.Reading, output.Reading);
    }

    [Fact]
    public async Task Execute_LayoutNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _layoutRepository.GetByIdAsync(id).Returns((DomainImports.ImportLayout?)null);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(ImportLayoutTestData.UpdateInput(id)));

        Assert.Equal("Layout de importação não encontrado.", exception.Message);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_CategoryNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(ImportLayoutTestData.UpdateInput(_layout.Id, categoryId: Guid.NewGuid())));

        Assert.Equal("Categoria não encontrada.", exception.Message);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(ImportLayoutTestData.UpdateInput(_layout.Id, accountId: Guid.NewGuid())));

        Assert.Equal("Conta não encontrada.", exception.Message);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyName_ThrowsDomainExceptionAndDoesNotPersist()
    {
        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(ImportLayoutTestData.UpdateInput(_layout.Id, name: "")));

        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_WithoutTheOptionsOfTheFormat_ThrowsDomainExceptionAndLeavesTheLayoutAsItWas()
    {
        var input = ImportLayoutTestData.UpdateInput(_layout.Id, "Novo", reading: ImportLayoutTestData.Reading() with { DelimitedText = null });

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));

        Assert.Equal("As opções do texto delimitado são obrigatórias.", exception.Message);
        Assert.Equal("Extrato TXT", _layout.Name.Value);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_MissingName_ThrowsAsAnEmptyOneAndLeavesTheLayoutAsItWas()
    {
        var input = ImportLayoutTestData.UpdateInput(_layout.Id) with { Name = null! };

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));

        Assert.Equal("O nome não pode ser vazio.", exception.Message);
        Assert.Equal("Extrato TXT", _layout.Name.Value);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_MissingReadingAndName_ThrowsTheReasonOfTheReadingAndLeavesTheLayoutAsItWas()
    {
        var input = ImportLayoutTestData.UpdateInput(_layout.Id) with { Name = null!, Reading = null! };

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute(input));

        Assert.Equal("A definição da leitura é obrigatória.", exception.Message);
        Assert.Equal("Extrato TXT", _layout.Name.Value);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_MissingReadingWithAnUnknownCategory_ThrowsNotFoundException()
    {
        var input = ImportLayoutTestData.UpdateInput(_layout.Id, categoryId: Guid.NewGuid()) with { Reading = null! };

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input));

        Assert.Equal("Categoria não encontrada.", exception.Message);
    }

    [Fact]
    public async Task Execute_MissingReadingOfAnUnknownLayout_ThrowsNotFoundException()
    {
        var input = ImportLayoutTestData.UpdateInput(Guid.NewGuid()) with { Reading = null! };

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(input));

        Assert.Equal("Layout de importação não encontrado.", exception.Message);
    }
}
