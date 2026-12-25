using System.Reflection;
using System.Text.Json;
using Denarius.Application.Shared;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding.Metadata;

namespace Denarius.WebAPI.Routing;

/// <summary>
/// The endpoints read the query string straight into the input of the use case, whose properties are in PascalCase. This gives
/// those properties the names a consumer writes, without the Application knowing about the query string. Only the inputs read with
/// <c>[FromQuery]</c>: a body keeps the names of its errors.
/// </summary>
internal sealed class CamelCaseQueryMetadataProvider : IBindingMetadataProvider, IDisplayMetadataProvider
{
    private static readonly HashSet<Type> QueryInputs = typeof(CamelCaseQueryMetadataProvider).Assembly.GetTypes()
        .Where(type => type.IsAssignableTo(typeof(ControllerBase)))
        .SelectMany(controller => controller.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly))
        .SelectMany(action => action.GetParameters())
        .Where(parameter => parameter.IsDefined(typeof(FromQueryAttribute)))
        .Select(parameter => parameter.ParameterType)
        .ToHashSet();

    public void CreateBindingMetadata(BindingMetadataProviderContext context)
    {
        if (QueryName(context.Key) is { } name)
            context.BindingMetadata.BinderModelName = name;
    }

    public void CreateDisplayMetadata(DisplayMetadataProviderContext context)
    {
        if (QueryName(context.Key) is { } name)
            context.DisplayMetadata.DisplayName = () => name;
    }

    private static string? QueryName(ModelMetadataIdentity key)
    {
        if (key.ContainerType is not { } container || key.PropertyInfo is not { } property || !QueryInputs.Contains(container))
            return null;

        // The errors of the page have always named it "Page" and "PageSize": changing them would change the contract.
        return property.DeclaringType == typeof(PageInput) ? null : JsonNamingPolicy.CamelCase.ConvertName(property.Name);
    }
}
