using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Mvc.ModelBinding.Metadata;

namespace Denarius.WebAPI.Binding;

public static partial class InvalidRequestExtensions
{
    private const string InvalidValue = "invalid value";
    private const string NoBody = "Envie os dados em JSON.";

    /// <summary>
    /// Answers a request that cannot be read as the input of the endpoint in the format of the other refusals: the reasons, in
    /// Portuguese, in <c>detail</c>, and by field, with its name in the contract, in <c>errors</c>. What was sent is never repeated.
    /// </summary>
    public static IMvcBuilder UseInvalidRequestAnswers(this IMvcBuilder builder)
    {
        builder.AddJsonOptions(options =>
        {
            options.JsonSerializerOptions.NumberHandling = JsonNumberHandling.Strict;
            // The exception, and not its text, which names the class of the server.
            options.AllowInputFormatterExceptionMessages = false;
        });
        builder.Services.ConfigureHttpJsonOptions(options => options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict);
        builder.AddMvcOptions(options =>
        {
            // A missing text goes on to the domain, which refuses it with its own message.
            options.SuppressImplicitRequiredAttributeForNonNullableReferenceTypes = true;
            UseFixedMessages(options.ModelBindingMessageProvider);
            options.ModelBinderProviders.Insert(0, new DayModelBinderProvider());
            options.ModelMetadataDetailsProviders.Add(new ValidationMessageProvider());
        });
        builder.Services.PostConfigure<ApiBehaviorOptions>(options => options.InvalidModelStateResponseFactory = Answer);

        return builder;
    }

    private static void UseFixedMessages(DefaultModelBindingMessageProvider messages)
    {
        messages.SetMissingRequestBodyRequiredValueAccessor(() => NoBody);
        messages.SetAttemptedValueIsInvalidAccessor((_, _) => InvalidValue);
        messages.SetNonPropertyAttemptedValueIsInvalidAccessor(_ => InvalidValue);
        messages.SetUnknownValueIsInvalidAccessor(_ => InvalidValue);
        messages.SetNonPropertyUnknownValueIsInvalidAccessor(() => InvalidValue);
        messages.SetValueIsInvalidAccessor(_ => InvalidValue);
        messages.SetValueMustBeANumberAccessor(_ => InvalidValue);
        messages.SetNonPropertyValueMustBeANumberAccessor(() => InvalidValue);
        messages.SetValueMustNotBeNullAccessor(_ => InvalidValue);
        messages.SetMissingBindRequiredValueAccessor(_ => InvalidValue);
        messages.SetMissingKeyOrValueAccessor(() => InvalidValue);
    }

    private static ObjectResult Answer(ActionContext context)
    {
        var errors = context.ModelState
            .Where(entry => entry.Value!.Errors.Count > 0)
            .Select(entry => (Field: ToField(entry.Key), entry.Value!.Errors))
            .Select(entry => (entry.Field, Reasons: entry.Errors.Select(error => ToReason(entry.Field, error)).ToArray()))
            .ToList();

        var problem = context.HttpContext.RequestServices.GetRequiredService<ProblemDetailsFactory>()
            .CreateProblemDetails(context.HttpContext, StatusCodes.Status400BadRequest, detail: string.Join(' ', errors.SelectMany(entry => entry.Reasons)));
        // Two keys can be the same field, as the id of the route and a property of the body with its name.
        var byField = errors.Where(entry => entry.Field.Length > 0)
            .GroupBy(entry => entry.Field)
            .ToDictionary(field => field.Key, field => field.SelectMany(entry => entry.Reasons).ToArray());
        if (byField.Count > 0)
            problem.Extensions["errors"] = byField;

        return new BadRequestObjectResult(problem) { ContentTypes = { "application/problem+json" } };
    }

    /// <summary>
    /// The serializer gives the path of the property (<c>$.items[0].value</c>). One with a name that no contract could have
    /// (<c>$['a b']</c>, <c>$.a-b</c>) was made up by who sent it, and the problem is then of the whole JSON, which is an empty field.
    /// A key that is not a path stays as it is.
    /// </summary>
    internal static string ToField(string key) => key.StartsWith('$') ? PathOfAContract().Match(key).Groups["field"].Value : key;

    [GeneratedRegex(@"^\$\.(?<field>[a-zA-Z][a-zA-Z0-9]*(\[[0-9]+\])*(\.[a-zA-Z][a-zA-Z0-9]*(\[[0-9]+\])*)*)\z")]
    private static partial Regex PathOfAContract();

    private static string ToReason(string field, ModelError error) => error switch
    {
        { Exception: JsonException } when field.Length is 0 => "O JSON enviado é inválido ou está incompleto.",
        { Exception: JsonException } => $"O campo {field} é inválido ou está incompleto.",
        { ErrorMessage: InvalidValue } => $"O parâmetro {field} é inválido.",
        // MVC tries to read a form in every endpoint, and gives the text of the failure, which repeats what was sent, to no field.
        { ErrorMessage: not NoBody } when field.Length is 0 => ReadFormOrFailAttribute.Message,
        _ => error.ErrorMessage
    };
}
