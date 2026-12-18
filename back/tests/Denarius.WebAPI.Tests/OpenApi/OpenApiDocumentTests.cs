using System.Text.Json.Nodes;
using Denarius.WebAPI.Controllers;
using Denarius.WebAPI.OpenApi;
using Denarius.WebAPI.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Denarius.WebAPI.Tests.OpenApi;

public class OpenApiDocumentTests
{
    private static async Task<JsonNode> GetDocumentAsync()
    {
        using var host = await new HostBuilder()
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    services.AddControllers(options => options.UseCamelCaseRoutes()).AddApplicationPart(typeof(ImportsController).Assembly);
                    services.AddOpenApiDocument();
                });
                webHost.Configure(app =>
                {
                    app.UseRouting();
                    app.UseEndpoints(endpoints =>
                    {
                        endpoints.MapControllers();
                        endpoints.MapOpenApi();
                    });
                });
            })
            .StartAsync();

        var json = await host.GetTestClient().GetStringAsync("/openapi/v1.json");
        return JsonNode.Parse(json)!;
    }

    [Fact]
    public async Task ImportPreview_DescribesTheMultipartOfTheContract()
    {
        var document = await GetDocumentAsync();

        var content = document["paths"]!["/api/imports/preview"]!["post"]!["requestBody"]!["content"]!.AsObject();

        // The file, the JSON of the definition and the optional account, as the consumer sends them; not the fields of the
        // definition flattened into a urlencoded form.
        Assert.Equal(["multipart/form-data"], content.Select(c => c.Key));
        var form = content["multipart/form-data"]!;
        var schema = form["schema"]!;
        Assert.Equal(["file", "reading", "accountId"], schema["properties"]!.AsObject().Select(p => p.Key));
        Assert.Equal(["file", "reading"], schema["required"]!.AsArray().Select(r => r!.GetValue<string>()));
        Assert.Equal("binary", schema["properties"]!["file"]!["format"]!.GetValue<string>());
        Assert.Equal("string", schema["properties"]!["reading"]!["type"]!.GetValue<string>());
        Assert.Equal("uuid", schema["properties"]!["accountId"]!["format"]!.GetValue<string>());
        Assert.Equal("application/json", form["encoding"]!["reading"]!["contentType"]!.GetValue<string>());
    }

    [Fact]
    public async Task ImportLayouts_KeepTheJsonBodyOfTheLayout()
    {
        var document = await GetDocumentAsync();

        var content = document["paths"]!["/api/imports/layouts"]!["post"]!["requestBody"]!["content"]!.AsObject();

        Assert.Contains("application/json", content.Select(c => c.Key));
        Assert.Equal("#/components/schemas/ImportLayoutInput", content["application/json"]!["schema"]!["$ref"]!.GetValue<string>());
    }

    [Fact]
    public async Task ListTransactions_OffersTheAccountNameAmongTheOrderings()
    {
        var document = await GetDocumentAsync();

        var parameters = document["paths"]!["/api/transactions"]!["get"]!["parameters"]!.AsArray();
        var orderBy = parameters.Single(p => p!["name"]!.GetValue<string>() == "orderBy")!;
        var schema = orderBy["schema"]!;
        var reference = schema["$ref"]?.GetValue<string>();
        if (reference is not null)
            schema = document["components"]!["schemas"]![reference.Split('/').Last()]!;

        var values = schema["enum"]!.AsArray().Select(v => v!.ToString()).ToList();
        Assert.Contains("accountName", values, StringComparer.OrdinalIgnoreCase);
    }
}
