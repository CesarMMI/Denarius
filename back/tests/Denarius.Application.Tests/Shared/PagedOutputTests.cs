using System.Text.Json;
using Denarius.Application.Shared;
using Denarius.Domain.Shared;

namespace Denarius.Application.Tests.Shared;

public class PagedOutputTests
{
    [Fact]
    public void From_ConvertsTheItemsInOrderAndKeepsTheTotal()
    {
        var result = new PagedResult<int>([2, 1], 42);

        var output = PagedOutput<string>.From(result, i => $"#{i}");

        Assert.Equal(["#2", "#1"], output.Items);
        Assert.Equal(42, output.Total);
    }

    [Fact]
    public void Serialize_IsAnObjectWithItemsAndTotal()
    {
        var output = new PagedOutput<string>(["a", "b"], 5);

        var json = JsonSerializer.Serialize(output, new JsonSerializerOptions(JsonSerializerDefaults.Web));

        Assert.Equal("""{"items":["a","b"],"total":5}""", json);
    }
}
