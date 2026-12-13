using Denarius.Application.Exceptions;
using Denarius.Application.UseCases.Imports.Layouts.Delete;
using Denarius.Domain.Repositories;
using NSubstitute;
using DomainImports = Denarius.Domain.Imports;

namespace Denarius.Application.Tests.UseCases.Imports.Layouts.Delete;

public class DeleteImportLayoutUseCaseTests
{
    private readonly IImportLayoutRepository _layoutRepository = Substitute.For<IImportLayoutRepository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IDeleteImportLayoutUseCase _useCase;

    public DeleteImportLayoutUseCaseTests()
    {
        _useCase = new DeleteImportLayoutUseCase(_layoutRepository, _unitOfWork);
    }

    [Fact]
    public async Task Execute_ExistingLayout_DeletesAndPersists()
    {
        var layout = ImportLayoutTestData.Layout();
        _layoutRepository.GetByIdAsync(layout.Id).Returns(layout);

        await _useCase.Execute(layout.Id);

        await _layoutRepository.Received(1).DeleteAsync(layout);
        await _unitOfWork.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task Execute_LayoutNotFound_ThrowsNotFoundExceptionAndDoesNotPersist()
    {
        var id = Guid.NewGuid();
        _layoutRepository.GetByIdAsync(id).Returns((DomainImports.ImportLayout?)null);

        var exception = await Assert.ThrowsAsync<NotFoundException>(() => _useCase.Execute(id));

        Assert.Equal("Layout de importação não encontrado.", exception.Message);
        await _layoutRepository.DidNotReceiveWithAnyArgs().DeleteAsync(default!);
        await _unitOfWork.DidNotReceive().SaveChangesAsync();
    }
}
