using System.Net;
using System.Net.Http.Json;
using System.Reflection;
using System.Text;
using Denarius.Application;
using Denarius.WebAPI.Binding;
using Denarius.WebAPI.Controllers;
using Denarius.WebAPI.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Denarius.WebAPI.Tests.Binding;

/// <summary>A body that cannot be read as the input of the endpoint: the answer points to the field and says nothing of the server.</summary>
public class InvalidJsonBodyTests
{
    private const string Message = "O JSON enviado é inválido.";

    /// <summary>Stands for every use case: an invalid body never reaches one.</summary>
    public class UnusedUseCase : DispatchProxy
    {
        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args) => throw new InvalidOperationException("The use case was called.");
    }

    private static async Task<IHost> CreateHostAsync() =>
        await new HostBuilder()
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries()).UseFixedJsonErrors().AddApplicationPart(typeof(AccountsController).Assembly);
                    foreach (var useCase in typeof(DependencyInjection).Assembly.GetExportedTypes().Where(t => t is { IsInterface: true, IsGenericType: false } && t.Name.EndsWith("UseCase")))
                        services.AddSingleton(useCase, _ => DispatchProxy.Create(useCase, typeof(UnusedUseCase)));
                });
                webHost.Configure(app =>
                {
                    app.UseRouting();
                    app.UseEndpoints(endpoints => endpoints.MapControllers());
                });
            })
            .StartAsync();

    private static async Task<IDictionary<string, string[]>> SendAsync(IHost host, string method, string route, string body)
    {
        using var request = new HttpRequestMessage(new HttpMethod(method), route) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        using var response = await host.GetTestClient().SendAsync(request);
        var text = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.DoesNotContain("Denarius", text);
        Assert.DoesNotContain("System.", text);

        return (await response.Content.ReadFromJsonAsync<ValidationProblemDetails>())!.Errors;
    }

    [Fact]
    public async Task EveryEndpointWithAJsonBody_NotAnObject_AnswersTheFixedMessage()
    {
        using var host = await CreateHostAsync();
        var endpoints = host.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>()
            .Where(e => e.Metadata.GetMetadata<ControllerActionDescriptor>()!.Parameters.Any(p => p.BindingInfo?.BindingSource == BindingSource.Body))
            .Select(e => (Method: e.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods.Single(), Route: e.RoutePattern.RawText!.Replace("{id}", Guid.NewGuid().ToString())))
            .ToList();

        Assert.NotEmpty(endpoints);
        foreach (var (method, route) in endpoints)
            Assert.Equal([Message], (await SendAsync(host, method, route, "[1]"))["$"]);
    }

    [Theory]
    [InlineData("api/accounts", """{"name":1}""", "$.name")]
    [InlineData("api/accounts", """{"name":"Cart""", "$.name")]
    [InlineData("api/transactions", """{"date":"ontem"}""", "$.date")]
    [InlineData("api/transactions/batch", """{"items":[{"value":1},{"value":"dez"}]}""", "$.items[1].value")]
    [InlineData("api/transactions/batch/delete", """{"ids":[1]}""", "$.ids[0]")]
    [InlineData("api/imports/layouts", """{"name":"Banco"}""", "$")]
    [InlineData("api/imports/layouts", """{"name":"Banco","reading":{}}""", "$.reading")]
    [InlineData("api/imports/layouts", """{"name":"Banco","reading":{"format":"planilha"}}""", "$.reading.format")]
    public async Task InvalidJson_AnswersTheFixedMessageAtTheFieldWithTheProblem(string route, string body, string key)
    {
        using var host = await CreateHostAsync();

        var errors = await SendAsync(host, "POST", route, body);

        Assert.Equal([Message], errors[key]);
    }

    [Theory]
    [InlineData("")]
    [InlineData("null")]
    public async Task EmptyBody_KeepsTheMessageOfTheFramework(string body)
    {
        using var host = await CreateHostAsync();

        var errors = await SendAsync(host, "POST", "api/accounts", body);

        Assert.Equal(["A non-empty request body is required."], errors[""]);
    }
}
