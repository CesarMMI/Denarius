using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.Extensions.Options;
using Microsoft.OpenApi;

namespace Denarius.WebAPI.OpenApi;

/// <summary>
/// Documents the default of each query parameter that has one. The document only shows the defaults written in the signature of the
/// action, and here they are the initial values of the properties of the input.
/// </summary>
internal sealed class QueryDefaultsTransformer(IOptions<JsonOptions> jsonOptions) : IOpenApiOperationTransformer
{
    public Task TransformAsync(OpenApiOperation operation, OpenApiOperationTransformerContext context, CancellationToken cancellationToken)
    {
        foreach (var description in context.Description.ParameterDescriptions)
        {
            if (description.Source != BindingSource.Query || description.ModelMetadata is not { ContainerType: { } input, PropertyGetter: { } getter } metadata)
                continue;

            var value = getter(Activator.CreateInstance(input)!);
            if (value is null)
                continue;

            var @default = JsonSerializer.SerializeToNode(value, metadata.ModelType, jsonOptions.Value.SerializerOptions);
            switch (operation.Parameters?.FirstOrDefault(parameter => parameter.Name == description.Name)?.Schema)
            {
                case OpenApiSchema schema:
                    schema.Default = @default;
                    break;
                case OpenApiSchemaReference reference:
                    reference.Default = @default;
                    break;
            }
        }

        return Task.CompletedTask;
    }
}
