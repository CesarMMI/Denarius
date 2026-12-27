using System.Text.Json.Nodes;
using Denarius.WebAPI.Binding;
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
                    services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries()).UseInvalidRequestAnswers().AddApplicationPart(typeof(ImportsController).Assembly);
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

    [Theory]
    [InlineData("/api/accounts", "orderBy", "name, balance, monthBalance, currentBalance")]
    [InlineData("/api/accounts", "balanceSign", "all, positive, negative, zero")]
    [InlineData("/api/categories", "orderBy", "name, transactionCount, balance")]
    [InlineData("/api/transactions", "orderBy", "date, description, value, categoryName, accountName")]
    [InlineData("/api/transactions", "type", "all, in, out")]
    public async Task Lists_OfferTheNamesOfTheValuesOfTheContract(string path, string name, string expected)
    {
        var document = await GetDocumentAsync();

        var parameter = document["paths"]![path]!["get"]!["parameters"]!.AsArray().Single(p => p!["name"]!.GetValue<string>() == name)!;
        var values = Resolve(document, parameter["schema"]!)["enum"]!.AsArray().Select(v => v!.GetValue<string>());

        Assert.Equal(expected, string.Join(", ", values));
    }

    /// <summary>Each transaction is one or the other: only the filter of the list has an <c>all</c>.</summary>
    [Fact]
    public async Task ReportTransactions_AreEitherInOrOut()
    {
        var document = await GetDocumentAsync();

        var item = Resolve(document, SuccessSchema(document, "/api/reports/transactions", "get")["items"]!);
        var values = Resolve(document, item["properties"]!["type"]!)["enum"]!.AsArray().Select(v => v!.GetValue<string>());

        Assert.Equal(["in", "out"], values);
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
    [InlineData("/api/accounts", "name, dateRef, withTransaction, balanceSign=\"all\", orderBy=\"name\", asc=true, page=1, pageSize=10")]
    [InlineData("/api/categories", "name, withTransaction, dateRef, orderBy=\"name\", asc=true, page=1, pageSize=10")]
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
    public async Task Deletions_TakeTheChoiceAboutTheTransactionsAsOptionalQueryParameters(string path)
    {
        var document = await GetDocumentAsync();

        var parameters = document["paths"]![path]!["delete"]!["parameters"]!.AsArray()
            .ToDictionary(p => p!["name"]!.GetValue<string>(), p => p!);

        Assert.Equal(["id", "deleteTransactions", "moveTransactionsTo"], parameters.Keys);
        Assert.All(parameters.Values.Skip(1), parameter =>
        {
            Assert.Equal("query", parameter["in"]!.GetValue<string>());
            Assert.False(parameter["required"]?.GetValue<bool>() ?? false);
        });
        var delete = parameters["deleteTransactions"]["schema"]!;
        Assert.Contains("boolean", delete["type"]!.ToJsonString());
        Assert.False(delete["default"]!.GetValue<bool>());
        var move = parameters["moveTransactionsTo"]["schema"]!;
        Assert.Contains("string", move["type"]!.ToJsonString());
        Assert.Equal("uuid", move["format"]!.GetValue<string>());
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

    [Theory]
    [InlineData("get", "/api/accounts", "200, 400")]
    [InlineData("post", "/api/accounts", "201, 400")]
    [InlineData("put", "/api/accounts/{id}", "200, 400, 404")]
    [InlineData("delete", "/api/accounts/{id}", "204, 400, 404")]
    [InlineData("get", "/api/categories", "200, 400")]
    [InlineData("post", "/api/categories", "201, 400")]
    [InlineData("put", "/api/categories/{id}", "200, 400, 404")]
    [InlineData("delete", "/api/categories/{id}", "204, 400, 404")]
    [InlineData("get", "/api/transactions", "200, 400")]
    [InlineData("post", "/api/transactions", "201, 400, 404")]
    [InlineData("put", "/api/transactions/{id}", "200, 400, 404")]
    [InlineData("delete", "/api/transactions/{id}", "204, 400, 404")]
    [InlineData("post", "/api/transactions/batch", "201, 400, 413")]
    [InlineData("post", "/api/transactions/batch/delete", "200, 400, 413")]
    [InlineData("get", "/api/imports/layouts", "200, 400")]
    [InlineData("get", "/api/imports/layouts/{id}", "200, 400, 404")]
    [InlineData("post", "/api/imports/layouts", "201, 400, 404, 413")]
    [InlineData("put", "/api/imports/layouts/{id}", "200, 400, 404, 413")]
    [InlineData("delete", "/api/imports/layouts/{id}", "204, 400, 404")]
    [InlineData("post", "/api/imports/preview", "200, 400, 413, 415")]
    [InlineData("get", "/api/reports/summary", "200, 400")]
    [InlineData("get", "/api/reports/expensesByCategory", "200, 400")]
    [InlineData("get", "/api/reports/incomeVsExpense", "200, 400")]
    [InlineData("get", "/api/reports/cumulativeExpenses", "200, 400")]
    [InlineData("get", "/api/reports/transactions", "200, 400")]
    public async Task Responses_AreTheStatusesOfTheEndpoint(string method, string path, string expected)
    {
        var document = await GetDocumentAsync();

        var statuses = document["paths"]![path]![method]!["responses"]!.AsObject().Select(response => response.Key).Order();

        Assert.Equal(expected, string.Join(", ", statuses));
    }

    [Fact]
    public async Task EveryOperation_DeclaresOneSuccessAndTheInvalidRequest()
    {
        var document = await GetDocumentAsync();

        // An endpoint that declares nothing gets a lone 200 from the framework, whatever it answers.
        Assert.All(Operations(document), operation =>
        {
            Assert.Single(operation.Responses, response => response.Key.StartsWith('2'));
            Assert.Contains("400", operation.Responses.Select(response => response.Key));
        });
    }

    [Fact]
    public async Task Successes_HaveABodyExceptTheDeletions()
    {
        var document = await GetDocumentAsync();

        Assert.All(Operations(document), operation =>
        {
            var (status, success) = operation.Responses.Single(response => response.Key.StartsWith('2'));
            Assert.Equal(status is not "204", success!["content"]?["application/json"]?["schema"] is not null);
        });
    }

    [Fact]
    public async Task Errors_HaveTheFormatOfTheApi()
    {
        var document = await GetDocumentAsync();

        var errors = Operations(document).SelectMany(operation => operation.Responses).Where(response => response.Key.StartsWith('4')).ToList();

        Assert.NotEmpty(errors);
        // The 415 of the file reading is the only one without a body.
        Assert.All(errors.Where(error => error.Key is "415"), error => Assert.Null(error.Value!["content"]));
        Assert.All(errors.Where(error => error.Key is not "415"), error =>
        {
            var content = Assert.Single(error.Value!["content"]!.AsObject());
            var schema = Resolve(document, content.Value!["schema"]!);

            Assert.Equal("application/problem+json", content.Key);
            Assert.Superset(new HashSet<string> { "title", "status", "detail" }, Properties(schema).ToHashSet());
            // Only an invalid request may say what is wrong by parameter or by item, and not always.
            Assert.Equal(error.Key is "400", Properties(schema).Contains("errors"));
            Assert.DoesNotContain("errors", schema["required"]?.AsArray().Select(r => r!.GetValue<string>()) ?? []);
        });
    }

    /// <summary>The schema of one item of the response or of the request: the path goes through the properties and into their items.</summary>
    private static JsonNode Follow(JsonNode document, JsonNode schema, string path)
    {
        foreach (var segment in path.Split('.', StringSplitOptions.RemoveEmptyEntries))
        {
            schema = Resolve(document, schema);
            schema = segment is "[]" ? schema["items"]! : schema["properties"]![segment]!;
        }

        return Resolve(document, schema);
    }

    [Theory]
    [InlineData("post", "/api/transactions", "date")]
    [InlineData("put", "/api/transactions/{id}", "date")]
    [InlineData("get", "/api/transactions", "items.[].date")]
    [InlineData("get", "/api/reports/transactions", "[].date")]
    [InlineData("post", "/api/imports/preview", "lines.[].date")]
    public async Task DatesOfTheResponses_AreDaysWithNoTime(string method, string path, string property)
    {
        var document = await GetDocumentAsync();

        var date = Follow(document, SuccessSchema(document, path, method), property);

        Assert.Equal("date", date["format"]!.GetValue<string>());
    }

    [Theory]
    [InlineData("post", "/api/transactions", "date")]
    [InlineData("put", "/api/transactions/{id}", "date")]
    [InlineData("post", "/api/transactions/batch", "items.[].date")]
    public async Task DatesOfTheRequests_KeepTheDateAndTimeFormat(string method, string path, string property)
    {
        var document = await GetDocumentAsync();

        var date = Follow(document, document["paths"]![path]![method]!["requestBody"]!["content"]!["application/json"]!["schema"]!, property);

        Assert.Equal("date-time", date["format"]!.GetValue<string>());
    }

    [Theory]
    [InlineData("post", "/api/transactions", "description")]
    [InlineData("put", "/api/transactions/{id}", "description")]
    [InlineData("get", "/api/transactions", "items.[].description")]
    [InlineData("get", "/api/reports/transactions", "[].description")]
    public async Task DescriptionsOfTheResponses_AreNeverNull(string method, string path, string property)
    {
        var document = await GetDocumentAsync();

        var description = Follow(document, SuccessSchema(document, path, method), property);

        Assert.Equal("\"string\"", description["type"]!.ToJsonString());
    }

    [Fact]
    public async Task DescriptionsOfAReadFile_AreNullOnlyInTheLineItself()
    {
        var document = await GetDocumentAsync();

        var line = Follow(document, SuccessSchema(document, "/api/imports/preview", "post"), "lines.[].description");
        var duplicate = document["components"]!["schemas"]!["ImportPreviewDuplicateOutput"]!["properties"]!["description"]!;

        Assert.Equal("""["null","string"]""", line["type"]!.ToJsonString());
        Assert.Equal("\"string\"", duplicate["type"]!.ToJsonString());
    }

    [Fact]
    public async Task Successes_AlwaysSendEveryField()
    {
        var document = await GetDocumentAsync();

        var optional = new SortedSet<string>(StringComparer.Ordinal);
        var visited = new HashSet<string>();
        var successes = Operations(document)
            .Select(operation => operation.Responses.Single(response => response.Key.StartsWith('2')).Value!["content"]?["application/json"]?["schema"]);
        foreach (var schema in successes.OfType<JsonNode>())
            CollectOptionalFields(document, schema, "", visited, optional);

        // The definition of the reading is the same object in the input, where these two may be missing.
        Assert.Equal(["ImportLayoutFieldInput.dateFormat", "ImportLayoutFieldInput.valueFormat"], optional);
    }

    [Fact]
    public async Task Numbers_AreNeverAlsoText()
    {
        var document = await GetDocumentAsync();

        var numbers = SchemasOfNumbers(document).ToList();

        Assert.NotEmpty(numbers);
        Assert.Empty(numbers
            .Where(number => number.Schema["type"]!.ToJsonString().Contains("\"string\"") || number.Schema["pattern"] is not null)
            .Select(number => number.Path));
    }

    [Theory]
    [InlineData("post", "/api/imports/layouts")]
    [InlineData("put", "/api/imports/layouts/{id}")]
    public async Task ImportLayouts_TakeTheDefaultsAsOptional(string method, string path)
    {
        var document = await GetDocumentAsync();

        var body = Follow(document, RequestSchema(document, path, method), "");

        Assert.Superset(new HashSet<string> { "defaultCategoryId", "defaultAccountId" }, Properties(body).ToHashSet());
        Assert.Equal(["name", "reading"], body["required"]!.AsArray().Select(r => r!.GetValue<string>()).Order());
    }

    [Theory]
    [InlineData("post", "/api/transactions", "description")]
    [InlineData("put", "/api/transactions/{id}", "description")]
    [InlineData("post", "/api/transactions/batch", "items.[].description")]
    public async Task DescriptionsOfTheRequests_AreNeverNull(string method, string path, string property)
    {
        var document = await GetDocumentAsync();

        var description = Follow(document, RequestSchema(document, path, method), property);

        Assert.Equal("\"string\"", description["type"]!.ToJsonString());
    }

    [Theory]
    [InlineData("/api/accounts")]
    [InlineData("/api/categories")]
    [InlineData("/api/transactions")]
    public async Task MonthsOfTheLists_AreDates(string path)
    {
        var document = await GetDocumentAsync();

        var parameter = document["paths"]![path]!["get"]!["parameters"]!.AsArray().Single(p => p!["name"]!.GetValue<string>() == "dateRef")!;
        var schema = Resolve(document, parameter["schema"]!);

        Assert.Contains("\"string\"", schema["type"]!.ToJsonString());
        Assert.Equal("date", schema["format"]?.GetValue<string>());
    }

    private static IEnumerable<(string Name, JsonObject Responses)> Operations(JsonNode document) =>
        from path in document["paths"]!.AsObject()
        from operation in path.Value!.AsObject()
        select ($"{operation.Key} {path.Key}", operation.Value!["responses"]!.AsObject());

    private static JsonNode SuccessSchema(JsonNode document, string path, string method)
    {
        var success = document["paths"]![path]![method]!["responses"]!.AsObject().Single(response => response.Key.StartsWith('2')).Value!;
        return Resolve(document, success["content"]!["application/json"]!["schema"]!);
    }

    private static JsonNode RequestSchema(JsonNode document, string path, string method) =>
        document["paths"]![path]![method]!["requestBody"]!["content"]!["application/json"]!["schema"]!;

    /// <summary>The fields that are not required in the schema and in everything inside it, named after their component.</summary>
    private static void CollectOptionalFields(JsonNode document, JsonNode schema, string name, HashSet<string> visited, ISet<string> optional)
    {
        if (schema["$ref"]?.GetValue<string>() is { } reference)
        {
            name = reference.Split('/').Last();
            if (!visited.Add(name))
                return;
            schema = Resolve(document, schema);
        }

        foreach (var combination in (string[])["allOf", "anyOf", "oneOf"])
            foreach (var part in schema[combination]?.AsArray() ?? [])
                CollectOptionalFields(document, part!, name, visited, optional);

        if (schema["items"] is { } items)
            CollectOptionalFields(document, items, $"{name}[]", visited, optional);

        var required = schema["required"]?.AsArray().Select(r => r!.GetValue<string>()).ToHashSet() ?? [];
        foreach (var (property, value) in schema["properties"]?.AsObject() ?? [])
        {
            if (!required.Contains(property))
                optional.Add($"{name}.{property}");
            CollectOptionalFields(document, value!, $"{name}.{property}", visited, optional);
        }
    }

    /// <summary>Every schema of the document with a number among its types, wherever it is.</summary>
    private static IEnumerable<(string Path, JsonObject Schema)> SchemasOfNumbers(JsonNode? node)
    {
        if (node is JsonObject schema && schema["type"] is JsonValue or JsonArray)
        {
            var type = schema["type"]!.ToJsonString();
            if (type.Contains("\"integer\"") || type.Contains("\"number\""))
                yield return (schema.GetPath(), schema);
        }

        var children = node switch
        {
            JsonObject parent => parent.Select(property => property.Value),
            JsonArray list => list,
            _ => []
        };
        foreach (var number in children.SelectMany(SchemasOfNumbers))
            yield return number;
    }

    private static IEnumerable<string> Properties(JsonNode schema) => schema["properties"]!.AsObject().Select(property => property.Key);

    private static JsonNode Resolve(JsonNode document, JsonNode schema)
    {
        var reference = schema["$ref"]?.GetValue<string>();
        return reference is null ? schema : document["components"]!["schemas"]![reference.Split('/').Last()]!;
    }
}
