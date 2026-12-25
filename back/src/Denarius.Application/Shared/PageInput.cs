using Denarius.Domain.Shared;

namespace Denarius.Application.Shared;

/// <summary>The page a list asks for. Without one, a list returns the first page with <see cref="DefaultSize"/> items.</summary>
public record PageInput(int Number = 1, int Size = PageInput.DefaultSize)
{
    public const int DefaultSize = Page.DefaultSize;
    public const int MaxSize = Page.MaxSize;

    public Page ToPage() => new(Number, Size);
}
