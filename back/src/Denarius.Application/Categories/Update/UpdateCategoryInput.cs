using System.Text.Json.Serialization;

namespace Denarius.Application.Categories.Update;

public record UpdateCategoryInput
{
    /// <summary>Comes from the route, never from the body.</summary>
    [JsonIgnore]
    public Guid Id { get; init; }

    public string Name { get; init; } = string.Empty;
    public string Color { get; init; } = string.Empty;

    public UpdateCategoryInput(string name, string color)
    {
        Name = name;
        Color = color;
    }
}
