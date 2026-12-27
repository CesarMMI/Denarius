using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace Denarius.WebAPI.OpenApi;

/// <summary>
/// Marks every property of an output as required, because the API always sends it, even when null. On its own, the document only
/// requires the ones that come from a constructor. An output is told by the name of its type.
/// </summary>
internal sealed class OutputSchemaTransformer : IOpenApiSchemaTransformer
{
    public Task TransformAsync(OpenApiSchema schema, OpenApiSchemaTransformerContext context, CancellationToken cancellationToken)
    {
        if (context.JsonTypeInfo.Type.Name.EndsWith("Output", StringComparison.Ordinal) && schema.Properties is { Count: > 0 } properties)
            schema.Required = properties.Keys.ToHashSet();

        return Task.CompletedTask;
    }
}
