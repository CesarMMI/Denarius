using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ApplicationModels;

namespace Denarius.WebAPI.Routing;

public static class RoutingExtensions
{
    /// <summary>Renders route tokens such as <c>[controller]</c> in camelCase (<c>CategoriesController</c> → <c>categories</c>).</summary>
    public static MvcOptions UseCamelCaseRoutes(this MvcOptions options)
    {
        options.Conventions.Add(new RouteTokenTransformerConvention(new CamelCaseRouteTransformer()));
        return options;
    }

    /// <summary>Names the parameters of the query string in camelCase (<c>OrderBy</c> → <c>orderBy</c>), in the errors and in the OpenAPI document.</summary>
    public static MvcOptions UseCamelCaseQueries(this MvcOptions options)
    {
        options.ModelMetadataDetailsProviders.Add(new CamelCaseQueryMetadataProvider());
        return options;
    }
}
