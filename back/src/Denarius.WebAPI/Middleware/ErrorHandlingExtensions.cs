namespace Denarius.WebAPI.Middleware;

public static class ErrorHandlingExtensions
{
    /// <summary>
    /// Every exception is answered by the <see cref="GlobalExceptionHandler"/>, and only what becomes a 500 is logged. Without the
    /// callback the framework logs none of them, because the handler answers them all.
    /// </summary>
    public static IServiceCollection AddErrorHandling(this IServiceCollection services) => services
        .AddExceptionHandler<GlobalExceptionHandler>()
        .AddProblemDetails()
        .Configure<ExceptionHandlerOptions>(options => options.SuppressDiagnosticsCallback =
            context => context.HttpContext.Response.StatusCode < StatusCodes.Status500InternalServerError);
}
