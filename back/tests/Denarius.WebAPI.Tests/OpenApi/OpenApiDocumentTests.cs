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
                    services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries()).AddApplicationPart(typeof(ImportsController).Assembly);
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
        Assert.Equal("#/components/schemas/CreateImportLayoutInput", content["application/json"]!["schema"]!["$ref"]!.GetValue<string>());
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

    [Fact]
    public async Task DeleteTransactionBatch_DescribesTheRouteOfTheContract()
    {
        var document = await GetDocumentAsync();

        var post = document["paths"]!["/api/transactions/batch/delete"]!["post"]!;
        var body = post["requestBody"]!["content"]!["application/json"]!["schema"]!;
        var input = Resolve(document, body);
        var ids = Resolve(document, input["properties"]!["ids"]!);
        var ok = post["responses"]!["200"]!["content"]!["application/json"]!["schema"]!;
        var output = Resolve(document, ok);

        Assert.Contains("array", ids["type"]!.ToJsonString());
        Assert.Contains("string", Resolve(document, ids["items"]!)["type"]!.ToJsonString());
        Assert.Contains("post", document["paths"]!["/api/transactions/batch/delete"]!.AsObject().Select(m => m.Key));
        Assert.Equal(["ids"], input["required"]!.AsArray().Select(r => r!.GetValue<string>()));
        Assert.Equal(["deleted"], output["properties"]!.AsObject().Select(p => p.Key));
        Assert.Contains("integer", output["properties"]!["deleted"]!["type"]!.ToJsonString());
    }

    [Theory]
    [InlineData("/api/accounts", "name, dateRef, withTransaction, balanceSign=0, orderBy=0, asc=true, page=1, pageSize=10")]
    [InlineData("/api/categories", "name, withTransaction, dateRef, orderBy=0, asc=true, page=1, pageSize=10")]
    [InlineData("/api/transactions", "description, dateRef, categoryId, accountId, type=\"all\", orderBy=\"date\", asc=false, page=1, pageSize=10")]
    [InlineData("/api/imports/layouts", "page=1, pageSize=10")]
    [InlineData("/api/reports/summary", "month")]
    [InlineData("/api/reports/expensesByCategory", "month")]
    [InlineData("/api/reports/incomeVsExpense", "month, months=12")]
    [InlineData("/api/reports/cumulativeExpenses", "month")]
    [InlineData("/api/reports/transactions", "month")]
    public async Task QueryParameters_HaveTheNamesAndTheDefaultsOfTheContract(string path, string expected)
    {
        var document = await GetDocumentAsync();

        var parameters = document["paths"]![path]!["get"]!["parameters"]!.AsArray()
            .Select(p => (Name: p!["name"]!.GetValue<string>(), Default: p["schema"]!["default"]?.ToJsonString()));

        Assert.Equal(expected, string.Join(", ", parameters.Select(p => p.Default is null ? p.Name : $"{p.Name}={p.Default}")));
    }

    [Theory]
    [InlineData("/api/accounts/{id}")]
    [InlineData("/api/categories/{id}")]
    [InlineData("/api/transactions/{id}")]
    [InlineData("/api/imports/layouts/{id}")]
    public async Task Updates_TakeTheIdFromTheRouteAndNotFromTheBody(string path)
    {
        var document = await GetDocumentAsync();

        var put = document["paths"]![path]!["put"]!;
        var body = Resolve(document, put["requestBody"]!["content"]!["application/json"]!["schema"]!);

        Assert.Equal(["path"], put["parameters"]!.AsArray().Where(p => p!["name"]!.GetValue<string>() == "id").Select(p => p!["in"]!.GetValue<string>()));
        Assert.DoesNotContain("id", body["properties"]!.AsObject().Select(p => p.Key));
    }

    [Theory]
    [InlineData("/api/accounts", "post")]
    [InlineData("/api/accounts/{id}", "put")]
    [InlineData("/api/categories", "post")]
    [InlineData("/api/categories/{id}", "put")]
    public async Task CreateAndUpdate_DescribeOnlyTheEntityItself(string path, string method)
    {
        var document = await GetDocumentAsync();

        Assert.Equal(["id", "createdAt", "updatedAt", "name", "color"], Properties(SuccessSchema(document, path, method)));
    }

    [Theory]
    [InlineData("/api/accounts", "balance, monthBalance, currentBalance, canDelete")]
    [InlineData("/api/categories", "transactionCount, balance, canDelete")]
    public async Task Lists_DescribeWhatComesFromTheTransactions(string path, string expected)
    {
        var document = await GetDocumentAsync();

        var items = Resolve(document, SuccessSchema(document, path, "get")["properties"]!["items"]!);
        var item = Resolve(document, items["items"]!);

        Assert.Equal($"id, createdAt, updatedAt, name, color, {expected}", string.Join(", ", Properties(item)));
    }

    private static JsonNode SuccessSchema(JsonNode document, string path, string method)
    {
        var success = document["paths"]![path]![method]!["responses"]!.AsObject().Single(response => response.Key.StartsWith('2')).Value!;
        return Resolve(document, success["content"]!["application/json"]!["schema"]!);
    }

    private static IEnumerable<string> Properties(JsonNode schema) => schema["properties"]!.AsObject().Select(property => property.Key);

    private static JsonNode Resolve(JsonNode document, JsonNode schema)
    {
        var reference = schema["$ref"]?.GetValue<string>();
        return reference is null ? schema : document["components"]!["schemas"]![reference.Split('/').Last()]!;
    }
}
