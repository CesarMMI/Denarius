using Denarius.Application.Imports.Layouts.List;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using NSubstitute;
using DomainImports = Denarius.Domain.Imports;

namespace Denarius.Application.Tests.Imports.Layouts.List;

public class ListImportLayoutsUseCaseTests
{
    private readonly IImportLayoutRepository _layoutRepository = Substitute.For<IImportLayoutRepository>();
    private readonly IListImportLayoutsUseCase _useCase;

    public ListImportLayoutsUseCaseTests()
    {
        _useCase = new ListImportLayoutsUseCase(_layoutRepository);
    }

    [Fact]
    public async Task Execute_ReturnsTheLayoutsInTheRepositoryOrderAndTheTotal()
    {
        var first = ImportLayoutTestData.Layout("A");
        var second = ImportLayoutTestData.Layout("B");
        _layoutRepository.ListAsync(Arg.Any<Page>()).Returns(new PagedResult<DomainImports.ImportLayout>([first, second], 25));

        var output = await _useCase.Execute(new ListImportLayoutsInput { Page = 2, PageSize = 2 });

        Assert.Equal(25, output.Total);
        Assert.Equal([first.Id, second.Id], output.Items.Select(i => i.Id));
        Assert.Equal(["A", "B"], output.Items.Select(i => i.Name));
        Assert.Equal([1, 2, 3], output.Items[0].Reading.Fields!.Select(f => f!.Position));
        await _layoutRepository.Received(1).ListAsync(new Page(2, 2));
    }

    [Fact]
    public async Task Execute_DefaultPage_AsksForTheFirstPageWithTheDefaultSize()
    {
        _layoutRepository.ListAsync(Arg.Any<Page>()).Returns(new PagedResult<DomainImports.ImportLayout>([], 0));

        var output = await _useCase.Execute(new ListImportLayoutsInput());

        Assert.Empty(output.Items);
        Assert.Equal(0, output.Total);
        await _layoutRepository.Received(1).ListAsync(new Page(1, 10));
    }
}
