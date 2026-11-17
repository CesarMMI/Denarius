using Denarius.Application.IO;
using Denarius.Domain.Repositories;

namespace Denarius.Application.Tests.IO;

public class PageInputTests
{
    [Fact]
    public void Constants_AreThoseOfThePage()
    {
        Assert.Equal(Page.DefaultSize, PageInput.DefaultSize);
        Assert.Equal(Page.MaxSize, PageInput.MaxSize);
    }

    [Fact]
    public void Default_IsTheFirstPageWithTheDefaultSize()
    {
        var input = new PageInput();

        Assert.Equal(1, input.Number);
        Assert.Equal(10, input.Size);
    }

    [Fact]
    public void ToPage_KeepsTheNumberAndTheSize()
    {
        var page = new PageInput(4, 25).ToPage();

        Assert.Equal(new Page(4, 25), page);
    }
}
