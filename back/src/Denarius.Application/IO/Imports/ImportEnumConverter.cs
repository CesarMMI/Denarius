using System.Text.Json.Serialization;

namespace Denarius.Application.IO.Imports;

/// <summary>
/// The converter of the enums of the import definition: names only. The default <see cref="JsonStringEnumConverter{TEnum}"/>
/// also accepts numbers, which would let a value that is not a member reach the mapping to the domain.
/// </summary>
public sealed class ImportEnumConverter<T>() : JsonStringEnumConverter<T>(allowIntegerValues: false) where T : struct, Enum;
