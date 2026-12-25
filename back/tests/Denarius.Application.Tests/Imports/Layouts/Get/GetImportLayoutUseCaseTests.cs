using Denarius.Application.Imports;
using Denarius.Application.Imports.Layouts.Get;
using Denarius.Application.Shared;
using NSubstitute;
using DomainImports = Denarius.Domain.Imports;
using IImportLayoutRepository = Denarius.Domain.Imports.IImportLayoutRepository;

namespace Denarius.Application.Tests.Imports.Layouts.Get;

public class GetImportLayoutUseCaseTests
{
    private readonly IImportLayoutRepository _layoutRepository = Substitute.For<IImportLayoutRepository>();
    private readonly IGetImportLayoutUseCase _useCase;

    public GetImportLayoutUseCaseTests()
    {
        _useCase = new GetImportLayoutUseCase(_layoutRepository);
    }

    [Fact]
    public async Task Execute_ExistingLayout_ReturnsItWithTheFieldsByPosition()
    {
        var categoryId = Guid.NewGuid();
        var layout = ImportLayoutTestData.Layout(categoryId: categoryId);
        _layoutRepository.GetByIdAsync(layout.Id).Returns(layout);

        var output = await _useCase.Execute(new GetImportLayoutInput(layout.Id));

        Assert.Equal(layout.Id, output.Id);
        Assert.Equal(layout.CreatedAt, output.CreatedAt);
        Assert.Equal(layout.UpdatedAt, output.UpdatedAt);
        Assert.Equal("Extrato TXT", output.Name);
        Assert.Equal(categoryId, output.DefaultCategoryId);
        Assert.Null(output.DefaultAccountId);
        Assert.Equal(ImportFormat.DelimitedText, output.Reading.Format);
        Assert.Equal(new DelimitedTextOptionsInput(";", 3), output.Reading.DelimitedText);
        Assert.Equal(1, output.Reading.SkippedLines);
        Assert.True(output.Reading.HasHeader);
        Assert.Equal([1, 2, 3], output.Reading.Fields!.Select(f => f!.Position));
    }

    [Fact]
    public async Task Execute_LayoutNotFound_ThrowsNotFoundException()
    {
        var id = Guid.NewGuid();
        _layoutRepository.GetByIdAsync(id).Returns((DomainImports.ImportLayout?)null);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(new GetImportLayoutInput(id)));

        Assert.Equal("Layout de importação não encontrado.", exception.Message);
    }
}
