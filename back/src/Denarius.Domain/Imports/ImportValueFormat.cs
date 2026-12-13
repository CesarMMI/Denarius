namespace Denarius.Domain.Imports;

/// <summary>The decimal and thousands marks of a value in a column.</summary>
public enum ImportValueFormat
{
    /// <summary>1.234,56</summary>
    CommaDecimal,

    /// <summary>1,234.56</summary>
    DotDecimal
}
