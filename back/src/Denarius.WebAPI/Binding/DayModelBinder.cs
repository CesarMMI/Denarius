using System.Globalization;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace Denarius.WebAPI.Binding;

/// <summary>
/// Reads a day of the query string in the forms of a date of a JSON body: <c>yyyy-MM-dd</c>, alone or with a time and an offset. The
/// day as written counts, and the rest, once valid, is ignored. MVC would take other forms too, and read <c>01/02/2026</c> as
/// January 2.
/// </summary>
public class DayModelBinder : IModelBinder
{
    private const string DayFormat = "yyyy-MM-dd";

    public Task BindModelAsync(ModelBindingContext bindingContext)
    {
        ArgumentNullException.ThrowIfNull(bindingContext);

        var value = bindingContext.ValueProvider.GetValue(bindingContext.ModelName).FirstValue;
        if (string.IsNullOrWhiteSpace(value))
            return Task.CompletedTask;

        if (TryRead(value, out var day))
            bindingContext.Result = ModelBindingResult.Success(day);
        else
            bindingContext.ModelState.TryAddModelError(bindingContext.ModelName, bindingContext.ModelMetadata.ModelBindingMessageProvider.ValueIsInvalidAccessor(value));

        return Task.CompletedTask;
    }

    private static bool TryRead(string value, out DateOnly day)
    {
        day = default;
        if (value.Length < DayFormat.Length
            || !DateOnly.TryParseExact(value[..DayFormat.Length], DayFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out day))
            return false;

        if (value.Length == DayFormat.Length)
            return true;

        // The form of the time and of the offset is the serializer's, tried on a day far from the ends of the calendar, where the
        // time zone of the server changes nothing. Then, the day written: its offset must not take it out of the calendar.
        return JsonSerializer.SerializeToElement("2000-01-01" + value[DayFormat.Length..]).TryGetDateTimeOffset(out _)
            && DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out _);
    }
}

public class DayModelBinderProvider : IModelBinderProvider
{
    public IModelBinder? GetBinder(ModelBinderProviderContext context) =>
        context.Metadata.UnderlyingOrModelType == typeof(DateOnly) ? new DayModelBinder() : null;
}
