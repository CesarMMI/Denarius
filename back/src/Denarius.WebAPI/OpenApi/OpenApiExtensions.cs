namespace Denarius.WebAPI.OpenApi;

public static class OpenApiExtensions
{
    /// <summary>The OpenAPI document of the API, served in development.</summary>
    public static IServiceCollection AddOpenApiDocument(this IServiceCollection services) =>
        services.AddOpenApi(options => options
            .AddSchemaTransformer<OutputSchemaTransformer>()
            .AddOperationTransformer<ImportPreviewFormTransformer>()
            .AddOperationTransformer<QueryDefaultsTransformer>());
}
