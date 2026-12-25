using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace Denarius.WebAPI.Binding;

public static class JsonBodyExtensions
{
    private const string InvalidJsonMessage = "O JSON enviado é inválido.";

    /// <summary>
    /// Answers a JSON body that cannot be read with a fixed message, at the path of the property (<c>$.name</c>). By default, the MVC
    /// repeats the text of the serializer's exception, which names the class of the server.
    /// </summary>
    public static IMvcBuilder UseFixedJsonErrors(this IMvcBuilder builder)
    {
        builder.AddJsonOptions(options => options.AllowInputFormatterExceptionMessages = false);

        // Without the text of the exception, the MVC would answer "The input was not valid.".
        builder.Services.PostConfigure<ApiBehaviorOptions>(options =>
        {
            var createResponse = options.InvalidModelStateResponseFactory;
            options.InvalidModelStateResponseFactory = context =>
            {
                foreach (var entry in context.ModelState.Values)
                    ReplaceJsonErrors(entry.Errors);

                return createResponse(context);
            };
        });

        return builder;
    }

    private static void ReplaceJsonErrors(ModelErrorCollection errors)
    {
        for (var i = 0; i < errors.Count; i++)
        {
            if (errors[i].Exception is JsonException)
                errors[i] = new ModelError(InvalidJsonMessage);
        }
    }
}
