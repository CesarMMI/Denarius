using Denarius.Application.Imports.Preview;
using Denarius.WebAPI.Controllers;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace Denarius.WebAPI.OpenApi;

/// <summary>
/// Describes the body of <see cref="ImportsController.Preview"/> as the consumer sends it: a multipart with the file, the JSON of the
/// definition and the optional account. Without it, the document shows the properties of the definition flattened into a urlencoded
/// form, because the file is read from the form and the definition is bound by a JSON binder.
/// </summary>
internal sealed class ImportPreviewFormTransformer : IOpenApiOperationTransformer
{
    public Task TransformAsync(OpenApiOperation operation, OpenApiOperationTransformerContext context, CancellationToken cancellationToken)
    {
        if (context.Description.ActionDescriptor is not ControllerActionDescriptor action
            || action.ControllerTypeInfo.AsType() != typeof(ImportsController)
            || action.ActionName != nameof(ImportsController.Preview))
            return Task.CompletedTask;

        operation.RequestBody = new OpenApiRequestBody
        {
            Required = true,
            Content = new Dictionary<string, OpenApiMediaType>
            {
                ["multipart/form-data"] = new()
                {
                    Schema = new OpenApiSchema
                    {
                        Type = JsonSchemaType.Object,
                        Required = new HashSet<string> { "file", "reading" },
                        Properties = new Dictionary<string, IOpenApiSchema>
                        {
                            ["file"] = new OpenApiSchema
                            {
                                Type = JsonSchemaType.String,
                                Format = "binary",
                                Description = $"Exatamente um arquivo, de até {ImportFile.MaxMegabytes} MB, em UTF-8 (com ou sem BOM) ou Windows-1252."
                            },
                            ["reading"] = new OpenApiSchema
                            {
                                Type = JsonSchemaType.String,
                                Description = "O JSON de um ImportReadingInput (a parte de leitura de um layout)."
                            },
                            ["accountId"] = new OpenApiSchema
                            {
                                Type = JsonSchemaType.String,
                                Format = "uuid",
                                Description = "Opcional. A conta das possíveis duplicadas."
                            }
                        }
                    },
                    Encoding = new Dictionary<string, OpenApiEncoding>
                    {
                        ["reading"] = new() { ContentType = "application/json" }
                    }
                }
            }
        };

        return Task.CompletedTask;
    }
}
