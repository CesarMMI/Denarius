using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.Extensions.Options;

namespace Denarius.WebAPI.Binding;

/// <summary>
/// Binds a form field that carries a JSON object (the part of a multipart request that is not the file) with the JSON options of the MVC,
/// so it reads the same body as <c>[FromBody]</c>. A field that is absent, empty, <c>null</c> or not valid for the type is a validation error
/// (the usual 400), with a fixed message and the path of the property: what was sent is never repeated.
/// </summary>
public class JsonFormFieldModelBinder(IOptions<JsonOptions> options) : IModelBinder
{
    public Task BindModelAsync(ModelBindingContext bindingContext)
    {
        ArgumentNullException.ThrowIfNull(bindingContext);

        var name = bindingContext.ModelName;
        var json = bindingContext.ValueProvider.GetValue(name).FirstValue;

        if (string.IsNullOrWhiteSpace(json))
            return Fail(bindingContext, name, $"O campo {name} é obrigatório.");

        object? model;
        try
        {
            model = JsonSerializer.Deserialize(json, bindingContext.ModelType, options.Value.JsonSerializerOptions);
        }
        catch (JsonException exception)
        {
            // The path ("$.fields[0].destination") names the property, never the value.
            var property = InvalidRequestExtensions.ToField(exception.Path ?? "");
            var field = property.Length is 0 ? name : $"{name}.{property}";
            return Fail(bindingContext, field, $"O campo {field} é inválido ou está incompleto.");
        }

        return model is null
            ? Fail(bindingContext, name, $"O campo {name} é obrigatório.")
            : Succeed(bindingContext, model);
    }

    private static Task Fail(ModelBindingContext bindingContext, string key, string message)
    {
        bindingContext.ModelState.TryAddModelError(key, message);
        bindingContext.Result = ModelBindingResult.Failed();
        return Task.CompletedTask;
    }

    private static Task Succeed(ModelBindingContext bindingContext, object model)
    {
        bindingContext.Result = ModelBindingResult.Success(model);
        return Task.CompletedTask;
    }
}
