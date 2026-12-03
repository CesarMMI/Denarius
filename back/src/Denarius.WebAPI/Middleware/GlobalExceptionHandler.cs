using Denarius.Domain.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using AppException = Denarius.Application.Exceptions.AppException;
using BatchValidationException = Denarius.Application.Exceptions.BatchValidationException;
using NotFoundException = Denarius.Application.Exceptions.NotFoundException;

namespace Denarius.WebAPI.Middleware;

public class GlobalExceptionHandler(IProblemDetailsService problemDetailsService) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        var problemDetails = exception is BatchValidationException batch ? BatchProblem(batch) : Problem(exception);

        httpContext.Response.StatusCode = problemDetails.Status!.Value;

        return await problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = problemDetails
        });
    }

    /// <summary>The errors by item, in the shape of the MVC validation, so that a consumer reads one format.</summary>
    private static HttpValidationProblemDetails BatchProblem(BatchValidationException exception) =>
        new(new Dictionary<string, string[]>(exception.Errors))
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Bad Request",
            Detail = exception.Message
        };

    private static ProblemDetails Problem(Exception exception)
    {
        var (statusCode, title) = MapException(exception);

        return new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = statusCode switch
            {
                StatusCodes.Status500InternalServerError => "Ocorreu um erro inesperado.",
                StatusCodes.Status413PayloadTooLarge => "O corpo da requisição passa do tamanho permitido.",
                _ => exception.Message
            }
        };
    }

    private static (int StatusCode, string Title) MapException(Exception exception) => exception switch
    {
        NotFoundException => (StatusCodes.Status404NotFound, "Not Found"),
        DomainException => (StatusCodes.Status400BadRequest, "Bad Request"),
        AppException => (StatusCodes.Status400BadRequest, "Bad Request"),
        // Thrown while reading a body over the endpoint's limit; other bad requests keep the generic answer.
        BadHttpRequestException { StatusCode: StatusCodes.Status413PayloadTooLarge } => (StatusCodes.Status413PayloadTooLarge, "Payload Too Large"),
        _ => (StatusCodes.Status500InternalServerError, "Internal Server Error")
    };
}
