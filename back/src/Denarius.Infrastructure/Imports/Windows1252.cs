namespace Denarius.Infrastructure.Imports;

/// <summary>
/// The Windows-1252 code page by a table of its own, so the reader needs no <c>CodePagesEncodingProvider</c> and no decoder
/// that throws with the bytes of the input.
/// </summary>
internal static class Windows1252
{
    /// <summary>The character of the five bytes that have none (0x81, 0x8D, 0x8F, 0x90 and 0x9D). It is not a character Windows-1252 can produce.</summary>
    public const char Undefined = '￿';

    // 0x80 to 0x9F; the other bytes map to the code point of the same value.
    private static readonly char[] HighRange =
    [
        '€', Undefined, '‚', 'ƒ', '„', '…', '†', '‡',
        'ˆ', '‰', 'Š', '‹', 'Œ', Undefined, 'Ž', Undefined,
        Undefined, '‘', '’', '“', '”', '•', '–', '—',
        '˜', '™', 'š', '›', 'œ', Undefined, 'ž', 'Ÿ',
    ];

    public static char Map(byte value) => value is >= 0x80 and <= 0x9F ? HighRange[value - 0x80] : (char)value;
}
