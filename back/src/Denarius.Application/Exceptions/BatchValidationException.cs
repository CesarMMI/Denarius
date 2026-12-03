namespace Denarius.Application.Exceptions;

/// <summary>
/// A batch with invalid items, refused as a whole. <see cref="Errors"/> holds, by item key (<c>items[i]</c>), the reasons.
/// The message is fixed: it is logged, and the items carry financial data.
/// </summary>
public class BatchValidationException(IReadOnlyDictionary<string, string[]> errors) : AppException("O lote tem itens inválidos.")
{
    public IReadOnlyDictionary<string, string[]> Errors { get; } = errors;
}
