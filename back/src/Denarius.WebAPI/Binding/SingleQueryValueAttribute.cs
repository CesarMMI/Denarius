using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Mvc.ModelBinding.Binders;

namespace Denarius.WebAPI.Binding;

/// <summary>
/// A query parameter that, when sent, has exactly one value. The MVC silently takes the first of a repeated parameter and treats one
/// without a value as not sent, which is too lenient for a choice that cannot be undone. Both are a validation error (the usual 400);
/// any other value is read as the MVC reads it.
/// </summary>
[AttributeUsage(AttributeTargets.Parameter)]
public sealed class SingleQueryValueAttribute : ModelBinderAttribute
{
    public SingleQueryValueAttribute() : base(typeof(SingleQueryValueModelBinder)) => BindingSource = BindingSource.Query;
}

public class SingleQueryValueModelBinder(ILoggerFactory loggerFactory) : IModelBinder
{
    public Task BindModelAsync(ModelBindingContext bindingContext)
    {
        ArgumentNullException.ThrowIfNull(bindingContext);

        var name = bindingContext.ModelName;
        var values = bindingContext.ValueProvider.GetValue(name).Values;

        if (values.Count > 1 || values is [var value] && string.IsNullOrWhiteSpace(value))
        {
            bindingContext.ModelState.TryAddModelError(name, $"Informe um só valor em {name}.");
            bindingContext.Result = ModelBindingResult.Failed();
            return Task.CompletedTask;
        }

        return new SimpleTypeModelBinder(bindingContext.ModelType, loggerFactory).BindModelAsync(bindingContext);
    }
}
