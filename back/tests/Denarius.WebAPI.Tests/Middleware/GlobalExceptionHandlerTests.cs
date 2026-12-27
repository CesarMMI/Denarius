using System.Net;
using System.Text.Json;
using Denarius.Application.Shared;
using Denarius.Domain.Shared;
using Denarius.WebAPI.Middleware;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using AppException = Denarius.Application.Shared.AppException;

namespace Denarius.WebAPI.Tests.Middleware;

public class GlobalExceptionHandlerTests : IAsyncLifetime
{
    private readonly CapturingLoggerProvider _logs = new();
    private IHost _host = null!;
    private HttpClient _client = null!;

    public async Task InitializeAsync()
    {
        _host = await new HostBuilder()
            .ConfigureLogging(logging => logging.AddProvider(_logs))
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    services.AddRouting();
                    services.AddErrorHandling();
                });
                webHost.Configure(app =>
                {
                    app.UseExceptionHandler();
                    app.UseRouting();
                    app.UseEndpoints(endpoints =>
                    {
                        endpoints.MapGet("/not-found", () => { throw new NotFoundException("Categoria não encontrada."); });
                        endpoints.MapGet("/domain-error", () => { throw new DomainException("Nome inválido."); });
                        endpoints.MapGet("/application-error", () => { throw new AppException("Falha de aplicação."); });
                        endpoints.MapGet("/unexpected", () => { throw new InvalidOperationException("stack trace secret"); });
                        endpoints.MapGet("/batch-error", () =>
                        {
                            throw new BatchValidationException(new Dictionary<string, string[]>
                            {
                                ["items[1]"] = ["O valor da transação não pode ser zero."],
                                ["items[4]"] = ["Categoria não encontrada.", "Conta não encontrada."]
                            });
                        });
                        endpoints.MapGet("/body-too-large", () => { throw new BadHttpRequestException("Request body too large. The max request body size is 4194304 bytes.", StatusCodes.Status413PayloadTooLarge); });
                        endpoints.MapGet("/other-bad-request", () => { throw new BadHttpRequestException("Unexpected end of request content.", StatusCodes.Status400BadRequest); });
                        endpoints.MapGet("/ok", () => Results.Ok("ok"));
                    });
                });
            })
            .StartAsync();

        _client = _host.GetTestClient();
    }

    public async Task DisposeAsync()
    {
        _client.Dispose();
        await _host.StopAsync();
        _host.Dispose();
    }

    [Fact]
    public async Task TryHandleAsync_NotFoundException_Returns404WithMessageAsDetail()
    {
        var response = await _client.GetAsync("/not-found");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("Not Found", problem.Title);
        Assert.Equal("Categoria não encontrada.", problem.Detail);
    }

    [Fact]
    public async Task TryHandleAsync_DomainException_Returns400WithMessageAsDetail()
    {
        var response = await _client.GetAsync("/domain-error");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("Nome inválido.", problem.Detail);
    }

    [Fact]
    public async Task TryHandleAsync_BatchValidationException_Returns400WithTheErrorsByItem()
    {
        var response = await _client.GetAsync("/batch-error");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = JsonSerializer.Deserialize<HttpValidationProblemDetails>(await response.Content.ReadAsStringAsync())!;
        Assert.Equal(400, problem.Status);
        Assert.Equal("Bad Request", problem.Title);
        Assert.Equal("O lote tem itens inválidos.", problem.Detail);
        Assert.Equal(["items[1]", "items[4]"], problem.Errors.Keys.Order());
        Assert.Equal(["O valor da transação não pode ser zero."], problem.Errors["items[1]"]);
        Assert.Equal(["Categoria não encontrada.", "Conta não encontrada."], problem.Errors["items[4]"]);
    }

    [Fact]
    public async Task TryHandleAsync_BodyTooLarge_Returns413WithAFixedDetail()
    {
        var response = await _client.GetAsync("/body-too-large");

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("4194304", body);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("O corpo da requisição passa do tamanho permitido.", problem.Detail);
    }

    [Fact]
    public async Task TryHandleAsync_OtherBadHttpRequest_KeepsTheGenericError()
    {
        var response = await _client.GetAsync("/other-bad-request");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("Ocorreu um erro inesperado.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task TryHandleAsync_ApplicationException_Returns400WithMessageAsDetail()
    {
        var response = await _client.GetAsync("/application-error");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("Falha de aplicação.", problem.Detail);
    }

    [Fact]
    public async Task TryHandleAsync_UnmappedException_Returns500WithGenericDetailAndDoesNotLeakExceptionMessage()
    {
        var response = await _client.GetAsync("/unexpected");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        var problem = JsonSerializer.Deserialize<ProblemDetails>(body)!;
        Assert.Equal("Ocorreu um erro inesperado.", problem.Detail);
        Assert.DoesNotContain("stack trace secret", body);
    }

    [Theory]
    [InlineData("/unexpected", "stack trace secret")]
    [InlineData("/other-bad-request", "Unexpected end of request content.")]
    public async Task UnexpectedException_IsLoggedOnceWithItsReason(string route, string reason)
    {
        await _client.GetAsync(route);

        var entry = Assert.Single(_logs.Entries, e => e.Level >= LogLevel.Warning);
        Assert.Equal(LogLevel.Error, entry.Level);
        Assert.Contains(reason, entry.Text);
    }

    [Theory]
    [InlineData("/not-found", "Categoria não encontrada.")]
    [InlineData("/domain-error", "Nome inválido.")]
    [InlineData("/application-error", "Falha de aplicação.")]
    [InlineData("/batch-error", "O lote tem itens inválidos.")]
    [InlineData("/body-too-large", "Request body too large.")]
    public async Task RefusedRequest_IsNotLogged(string route, string reason)
    {
        await _client.GetAsync(route);

        Assert.NotEmpty(_logs.Entries); // the capture works: the request itself is logged
        Assert.DoesNotContain(reason, _logs.Text);
        Assert.DoesNotContain(_logs.Entries, e => e.Level >= LogLevel.Warning);
    }

    /// <summary>The handler declines to answer a client that does not accept JSON, and the framework answers in its place.</summary>
    [Theory]
    [InlineData("/domain-error", HttpStatusCode.BadRequest, 0)]
    [InlineData("/unexpected", HttpStatusCode.InternalServerError, 1)]
    public async Task ClientThatDoesNotAcceptJson_FollowsTheSameRule(string route, HttpStatusCode status, int logged)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, route);
        request.Headers.Accept.ParseAdd("text/html");

        var response = await _client.SendAsync(request);

        Assert.Equal(status, response.StatusCode);
        Assert.Equal(logged, _logs.Entries.Count(e => e.Level >= LogLevel.Warning));
    }

    [Fact]
    public async Task NoException_RequestPassesThroughUnmodified()
    {
        var response = await _client.GetAsync("/ok");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static async Task<ProblemDetails> ReadProblemDetailsAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<ProblemDetails>(body)!;
    }
}
