using System.Globalization;

namespace Denarius.Domain.Shared;

/// <summary>Numbers as the messages write them, in pt-BR, whatever the culture of the server: a message takes its limit from the constant.</summary>
public static class MessageNumbers
{
    private static readonly NumberFormatInfo Portuguese = new() { NumberGroupSeparator = ".", NumberDecimalSeparator = "," };

    /// <summary>2000 as "2.000".</summary>
    public static string ToMessage(this int value) => value.ToString("N0", Portuguese);

    /// <summary>1234.5 as "1.234,50".</summary>
    public static string ToMessage(this decimal value) => value.ToString("N2", Portuguese);
}
