using Denarius.Application.Exceptions;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Denarius.WebAPI.Binding;

/// <summary>
/// Reads the form before the model binding, so that a request whose form cannot be read gets the same answer as any other invalid
/// request: a 400 with a fixed message, and not the text of the framework's exception, which can carry what was sent.
/// Two cases: a broken multipart (an <see cref="InvalidDataException"/> for a malformed part, an <see cref="IOException"/> for a body that
/// ends before the closing boundary) and a text field over <paramref name="maxFieldLength"/> characters (the framework only limits the
/// length of a field in a urlencoded form, not in a multipart).
/// A body over the size limit of the endpoint throws a <see cref="BadHttpRequestException"/> (an <see cref="IOException"/>) that is not caught here: it is the 413 that the <c>GlobalExceptionHandler</c> already translates.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class ReadFormOrFailAttribute(int maxFieldLength) : Attribute, IAsyncResourceFilter
{
    public const string Message = "O formulário enviado é inválido.";

    /// <summary>After the filters that set the limits of the request and of the form (order 900), which this one needs to be in place.</summary>
    public int Order => 1000;

    public async Task OnResourceExecutionAsync(ResourceExecutingContext context, ResourceExecutionDelegate next)
    {
        IFormCollection form;
        try
        {
            form = await context.HttpContext.Request.ReadFormAsync(context.HttpContext.RequestAborted);
        }
        // BadHttpRequestException derives from IOException: the one over the size limit (413) is left to the GlobalExceptionHandler.
        catch (Exception exception) when (exception is InvalidDataException or IOException and not BadHttpRequestException)
        {
            throw new AppException(Message);
        }

        if (form.Any(field => field.Value.Any(value => value is { Length: var length } && length > maxFieldLength)))
            throw new AppException(Message);

        await next();
    }
}
