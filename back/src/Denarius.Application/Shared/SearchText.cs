namespace Denarius.Application.Shared;

internal static class SearchText
{
    /// <summary>
    /// The text to search for, without the white space at its ends, or <c>null</c> when there is nothing to search for. One with the
    /// null character is refused: the database does not accept it, and no saved text has it.
    /// </summary>
    public static string? ToSearchText(this string? text)
    {
        text = text?.Trim();

        if (string.IsNullOrEmpty(text))
            return null;

        return text.Contains('\0') ? throw new AppException("O texto da busca tem um caractere inválido.") : text;
    }
}
