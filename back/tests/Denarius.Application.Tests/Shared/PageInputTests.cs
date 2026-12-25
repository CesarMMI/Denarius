using Denarius.Application.Shared;
using Denarius.Domain.Shared;

namespace Denarius.Application.Tests.Shared;

public class PageInputTests
{
    private sealed record AnyListInput : PageInput;

    [Fact]
    public void Constants_AreThoseOfThePage()
    {
        Assert.Equal(Page.DefaultSize, PageInput.DefaultSize);
        Assert.Equal(Page.MaxSize, PageInput.MaxSize);
    }

    [Fact]
    public void Default_IsTheFirstPageWithTheDefaultSize()
    {
        var input = new AnyListInput();

        Assert.Equal(1, input.Page);
        Assert.Equal(10, input.PageSize);
    }

    [Fact]
    public void ToPage_KeepsTheNumberAndTheSize()
    {
        var page = new AnyListInput { Page = 4, PageSize = 25 }.ToPage();

        Assert.Equal(new Page(4, 25), page);
    }
}
