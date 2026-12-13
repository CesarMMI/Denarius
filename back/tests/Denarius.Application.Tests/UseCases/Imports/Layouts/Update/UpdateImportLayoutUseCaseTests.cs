using Denarius.Application.Exceptions;
using Denarius.Application.UseCases.Imports.Layouts.Update;
using Denarius.Domain.Entities;
using Denarius.Domain.Exceptions;
using Denarius.Domain.Repositories;
using Denarius.Domain.ValueObjects;
using NSubstitute;
using DomainImports = Denarius.Domain.Imports;

namespace Denarius.Application.Tests.UseCases.Imports.Layouts.Update;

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
        var category = new Category("Mercado", new Color("#FF0000"));
        _categoryRepository.GetByIdAsync(category.Id).Returns(category);
        var reading = ImportLayoutTestData.Reading(separator: "|", columnCount: 2, skippedLines: 0, hasHeader: false, invertSign: true, fields:
        [
            new(2, Denarius.Application.IO.Imports.ImportFieldDestination.Date, Denarius.Application.IO.Imports.ImportDateFormat.MonthDayYear),
            new(1, Denarius.Application.IO.Imports.ImportFieldDestination.Value, ValueFormat: Denarius.Application.IO.Imports.ImportValueFormat.DotDecimal)
        ]);

        var output = await _useCase.Execute((_layout.Id, ImportLayoutTestData.Input("Novo", category.Id, null, reading)));

        Assert.Equal(_layout.Id, output.Id);
        Assert.Equal("Novo", output.Name);
        Assert.Equal(category.Id, output.DefaultCategoryId);
        Assert.Null(output.DefaultAccountId);
        Assert.Equal("|", output.Reading.DelimitedText!.Separator);
        Assert.Equal(2, output.Reading.DelimitedText.ColumnCount);
        Assert.Equal(0, output.Reading.SkippedLines);
        Assert.False(output.Reading.HasHeader);
        Assert.True(output.Reading.InvertSign);
        Assert.Equal([1, 2], output.Reading.Fields!.Select(f => f!.Position));
        Assert.Equal(2, _layout.Fields.Count);
        Assert.Null(_layout.DefaultAccountId);
        await _layoutRepository.Received(1).UpdateAsync(_layout);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_SameReadingAsSent_ReturnsItBack()
    {
        var input = ImportLayoutTestData.Input();

        var output = await _useCase.Execute((_layout.Id, input));

        ImportLayoutTestData.AssertSameReading(input.Reading, output.Reading);
    }

    [Fact]
    public async Task Execute_LayoutNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _layoutRepository.GetByIdAsync(id).Returns((DomainImports.ImportLayout?)null);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute((id, ImportLayoutTestData.Input())));

        Assert.Equal("Layout de importação não encontrado.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().UpdateAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_CategoryNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute((_layout.Id, ImportLayoutTestData.Input(categoryId: Guid.NewGuid()))));

        Assert.Equal("Categoria não encontrada.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().UpdateAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute((_layout.Id, ImportLayoutTestData.Input(accountId: Guid.NewGuid()))));

        Assert.Equal("Conta não encontrada.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().UpdateAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_EmptyName_ThrowsDomainExceptionAndDoesNotPersist()
    {
        await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute((_layout.Id, ImportLayoutTestData.Input(name: ""))));

        await _layoutRepository.DidNotReceiveWithAnyArgs().UpdateAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_WithoutTheOptionsOfTheFormat_ThrowsDomainExceptionAndLeavesTheLayoutAsItWas()
    {
        var input = ImportLayoutTestData.Input("Novo", reading: ImportLayoutTestData.Reading() with { DelimitedText = null });

        var exception = await Assert.ThrowsAsync<DomainException>(() => _useCase.Execute((_layout.Id, input)));

        Assert.Equal("As opções do texto delimitado são obrigatórias.", exception.Message);
        Assert.Equal("Extrato TXT", _layout.Name);
        await _layoutRepository.DidNotReceiveWithAnyArgs().UpdateAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
