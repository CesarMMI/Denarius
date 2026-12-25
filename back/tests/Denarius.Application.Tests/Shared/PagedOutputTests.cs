using System.Text.Json;
using Denarius.Application.Shared;

namespace Denarius.Application.Tests.Shared;

public class PagedOutputTests
{
    private sealed record AnyListOutput(IReadOnlyList<string> Items, int Total) : PagedOutput<string>(Items, Total);

    [Fact]
    public void Serialize_IsAnObjectWithItemsAndTotal()
    {
        var output = new AnyListOutput(["a", "b"], 5);

        var json = JsonSerializer.Serialize(output, new JsonSerializerOptions(JsonSerializerDefaults.Web));

        Assert.Equal("""{"items":["a","b"],"total":5}""", json);
    }
}
