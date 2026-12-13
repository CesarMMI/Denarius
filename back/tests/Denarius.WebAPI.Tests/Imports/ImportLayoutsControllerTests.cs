using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Denarius.Application.Exceptions;
using Denarius.Application.IO;
using Denarius.Application.IO.Imports;
using Denarius.Application.UseCases.Imports.Layouts.Create;
using Denarius.Application.UseCases.Imports.Layouts.Delete;
using Denarius.Application.UseCases.Imports.Layouts.Get;
using Denarius.Application.UseCases.Imports.Layouts.List;
using Denarius.Application.UseCases.Imports.Layouts.Update;
using Denarius.Domain.Exceptions;
using Microsoft.AspNetCore.Http.Metadata;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using DomainImports = Denarius.Domain.Imports;
using static Denarius.WebAPI.Tests.Imports.ImportsTestSupport;

namespace Denarius.WebAPI.Tests.Imports;

public class ImportLayoutsControllerTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private static ImportLayoutOutput MakeOutput(string name = "Extrato TXT", Guid? categoryId = null, Guid? accountId = null)
    {
        // The fields are given out of order: the use case's output has them by position, and the fake just passes it through.
        var reading = new DomainImports.DelimitedTextReading(";", 3, 1, true, false,
        [
            new DomainImports.ImportLayoutField(3, DomainImports.ImportFieldDestination.Value, valueFormat: DomainImports.ImportValueFormat.CommaDecimal),
            new DomainImports.ImportLayoutField(1, DomainImports.ImportFieldDestination.Date, DomainImports.ImportDateFormat.DayMonthYear),
            new DomainImports.ImportLayoutField(2, DomainImports.ImportFieldDestination.Description)
        ]);
        return new ImportLayoutOutput(new DomainImports.DelimitedTextImportLayout(name, categoryId, accountId, reading));
    }

    private sealed class Calls
    {
        public List<ImportLayoutInput> Created { get; } = [];
        public List<(Guid Id, ImportLayoutInput Input)> Updated { get; } = [];
        public List<Guid> Got { get; } = [];
        public List<Guid> Deleted { get; } = [];
        public List<PageInput> Listed { get; } = [];
        public int Total => Created.Count + Updated.Count + Got.Count + Deleted.Count + Listed.Count;
    }

    private static Task<IHost> CreateLayoutsHostAsync(
        Calls calls,
        Func<ImportLayoutInput, ImportLayoutOutput>? create = null,
        Func<(Guid Id, ImportLayoutInput Input), ImportLayoutOutput>? update = null,
        Func<Guid, ImportLayoutOutput>? get = null,
        Action<Guid>? delete = null,
        Func<PageInput, PagedOutput<ImportLayoutOutput>>? list = null) =>
        CreateHostAsync(services =>
        {
            services.AddSingleton<ICreateImportLayoutUseCase>(new FakeCreate(input => { calls.Created.Add(input); return (create ?? (_ => MakeOutput()))(input); }));
            services.AddSingleton<IUpdateImportLayoutUseCase>(new FakeUpdate(input => { calls.Updated.Add(input); return (update ?? (_ => MakeOutput()))(input); }));
            services.AddSingleton<IGetImportLayoutUseCase>(new FakeGet(id => { calls.Got.Add(id); return (get ?? (_ => MakeOutput()))(id); }));
            services.AddSingleton<IDeleteImportLayoutUseCase>(new FakeDelete(id => { calls.Deleted.Add(id); delete?.Invoke(id); }));
            services.AddSingleton<IListImportLayoutsUseCase>(new FakeList(page => { calls.Listed.Add(page); return (list ?? (_ => new PagedOutput<ImportLayoutOutput>([MakeOutput()], 1)))(page); }));
        });

    private static StringContent Json(string json) => new(json, Encoding.UTF8, "application/json");

    private static async Task<ProblemDetails> ReadProblemAsync(HttpResponseMessage response) =>
        JsonSerializer.Deserialize<ProblemDetails>(await response.Content.ReadAsStringAsync(), JsonOptions)!;

    private static async Task<JsonNode> ReadJsonAsync(HttpResponseMessage response) =>
        JsonNode.Parse(await response.Content.ReadAsStringAsync())!;

    // --- Create ---

    [Fact]
    public async Task Create_ValidBody_Returns201WithLocationAndTheLayout()
    {
        var calls = new Calls();
        var categoryId = Guid.NewGuid();
        var accountId = Guid.NewGuid();
        var output = MakeOutput(categoryId: categoryId, accountId: accountId);
        using var host = await CreateLayoutsHostAsync(calls, create: _ => output);
        var body = With(With(ValidLayoutJson, "defaultCategoryId", categoryId.ToString()), "defaultAccountId", accountId.ToString());

        var response = await host.GetTestClient().PostAsync("/api/imports/layouts", Json(body));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal($"/api/imports/layouts/{output.Id}", response.Headers.Location?.ToString());
        var received = Assert.Single(calls.Created);
        Assert.Equal("Extrato TXT", received.Name);
        Assert.Equal(categoryId, received.DefaultCategoryId);
        Assert.Equal(accountId, received.DefaultAccountId);
        Assert.Equal(ImportFormat.DelimitedText, received.Reading.Format);
        Assert.Equal(new DelimitedTextOptionsInput(";", 3), received.Reading.DelimitedText);
        Assert.Equal(1, received.Reading.SkippedLines);
        Assert.True(received.Reading.HasHeader);
        Assert.False(received.Reading.InvertSign);
        Assert.Equal(
            [
                new ImportLayoutFieldInput(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear),
                new ImportLayoutFieldInput(2, ImportFieldDestination.Description),
                new ImportLayoutFieldInput(3, ImportFieldDestination.Value, ValueFormat: ImportValueFormat.CommaDecimal)
            ],
            received.Reading.Fields);
        var json = await ReadJsonAsync(response);
        Assert.Equal(output.Id, json["id"]!.GetValue<Guid>());
        Assert.Equal(categoryId, json["defaultCategoryId"]!.GetValue<Guid>());
        Assert.Equal("delimitedText", json["reading"]!["format"]!.GetValue<string>());
        Assert.Equal(";", json["reading"]!["delimitedText"]!["separator"]!.GetValue<string>());
    }

    [Fact]
    public async Task Create_OutputHasTheFieldsByPositionAndTheEnumsAsText()
    {
        using var host = await CreateLayoutsHostAsync(new Calls());

        var response = await host.GetTestClient().PostAsync("/api/imports/layouts", Json(ValidLayoutJson));

        var fields = (await ReadJsonAsync(response))["reading"]!["fields"]!.AsArray();
        Assert.Equal([1, 2, 3], fields.Select(f => f!["position"]!.GetValue<int>()));
        Assert.Equal(["date", "description", "value"], fields.Select(f => f!["destination"]!.GetValue<string>()));
        Assert.Equal("dayMonthYear", fields[0]!["dateFormat"]!.GetValue<string>());
        Assert.Equal("commaDecimal", fields[2]!["valueFormat"]!.GetValue<string>());
    }

    [Fact]
    public async Task Create_DomainRuleBroken_Returns400WithTheDetail()
    {
        using var host = await CreateLayoutsHostAsync(new Calls(), create: _ => throw new DomainException("O layout deve ter exatamente um campo de data."));

        var response = await host.GetTestClient().PostAsync("/api/imports/layouts", Json(ValidLayoutJson));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O layout deve ter exatamente um campo de data.", (await ReadProblemAsync(response)).Detail);
    }

    [Theory]
    [InlineData("Categoria não encontrada.")]
    [InlineData("Conta não encontrada.")]
    public async Task Create_UnknownDefault_Returns404(string message)
    {
        using var host = await CreateLayoutsHostAsync(new Calls(), create: _ => throw new NotFoundException(message));

        var response = await host.GetTestClient().PostAsync("/api/imports/layouts", Json(ValidLayoutJson));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(message, (await ReadProblemAsync(response)).Detail);
    }

    [Fact]
    public async Task Create_UnexpectedError_Returns500WithTheGenericDetail()
    {
        using var host = await CreateLayoutsHostAsync(new Calls(), create: _ => throw new InvalidOperationException("stack trace secret"));

        var response = await host.GetTestClient().PostAsync("/api/imports/layouts", Json(ValidLayoutJson));

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("Ocorreu um erro inesperado.", (await ReadProblemAsync(response)).Detail);
    }

    // What the contract marks as required, and what is not a valid value, is the MVC validation (400), and the use case is not called.
    public static TheoryData<string> MissingProperties =>
    [
        "name",
        "reading",
        "reading/format",
        "reading/skippedLines",
        "reading/hasHeader",
        "reading/invertSign",
        "reading/fields",
        "reading/fields/0/position",
        "reading/fields/0/destination",
        "reading/delimitedText/separator",
        "reading/delimitedText/columnCount"
    ];

    [Theory]
    [MemberData(nameof(MissingProperties))]
    public async Task Create_MissingRequiredProperty_Returns400AndDoesNotCallTheUseCase(string path)
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);

        var response = await host.GetTestClient().PostAsync("/api/imports/layouts", Json(Without(ValidLayoutJson, path)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, calls.Total);
    }

    [Theory]
    [InlineData("reading/format", 0)]
    [InlineData("reading/format", "pdf")]
    [InlineData("reading/fields/0/destination", 7)]
    [InlineData("reading/fields/0/destination", 0)]
    [InlineData("reading/fields/0/destination", "7")]
    [InlineData("reading/fields/0/destination", "other")]
    [InlineData("reading/fields/0/dateFormat", 1)]
    [InlineData("reading/fields/0/dateFormat", "other")]
    [InlineData("reading/fields/2/valueFormat", 0)]
    [InlineData("reading/fields/2/valueFormat", "other")]
    public async Task Create_EnumThatIsNotOneOfTheNames_Returns400AndDoesNotCallTheUseCase(string path, object value)
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);
        var node = value is int number ? JsonValue.Create(number) : JsonValue.Create((string)value);

        var response = await host.GetTestClient().PostAsync("/api/imports/layouts", Json(With(ValidLayoutJson, path, node)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, calls.Total);
    }

    [Theory]
    [InlineData("reading/skippedLines", "abc")]
    [InlineData("reading/hasHeader", "yes")]
    [InlineData("reading/delimitedText/columnCount", "three")]
    [InlineData("defaultCategoryId", "not-a-uuid")]
    public async Task Create_PropertyOfTheWrongType_Returns400(string path, string value)
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);

        var response = await host.GetTestClient().PostAsync("/api/imports/layouts", Json(With(ValidLayoutJson, path, JsonValue.Create(value))));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, calls.Total);
    }

    [Fact]
    public async Task Create_MalformedOrEmptyBody_Returns400()
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);
        var client = host.GetTestClient();

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsync("/api/imports/layouts", Json("{\"name\":"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsync("/api/imports/layouts", Json(""))).StatusCode);
        Assert.Equal(0, calls.Total);
    }

    [Fact]
    public async Task Create_ReadingNull_Returns400()
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);

        var response = await host.GetTestClient().PostAsync("/api/imports/layouts", Json(With(ValidLayoutJson, "reading", null)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, calls.Total);
    }

    [Fact]
    public async Task Create_OptionalPropertiesAbsent_PassTheDefaults()
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);
        var body = Without(Without(ValidLayoutJson, "defaultCategoryId"), "defaultAccountId");
        body = Without(Without(body, "reading/fields/0/dateFormat"), "reading/fields/2/valueFormat");

        var response = await host.GetTestClient().PostAsync("/api/imports/layouts", Json(body));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var received = Assert.Single(calls.Created);
        Assert.Null(received.DefaultCategoryId);
        Assert.Null(received.DefaultAccountId);
        Assert.Null(received.Reading.Fields![0]!.DateFormat);
    }

    // --- Get ---

    [Fact]
    public async Task Get_ExistingLayout_Returns200()
    {
        var output = MakeOutput();
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls, get: _ => output);

        var response = await host.GetTestClient().GetAsync($"/api/imports/layouts/{output.Id}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(output.Id, Assert.Single(calls.Got));
        Assert.Equal(output.Id, (await ReadJsonAsync(response))["id"]!.GetValue<Guid>());
    }

    [Fact]
    public async Task Get_UnknownLayout_Returns404()
    {
        using var host = await CreateLayoutsHostAsync(new Calls(), get: _ => throw new NotFoundException("Layout de importação não encontrado."));

        var response = await host.GetTestClient().GetAsync($"/api/imports/layouts/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("Layout de importação não encontrado.", (await ReadProblemAsync(response)).Detail);
    }

    [Fact]
    public async Task Get_IdThatIsNotAUuid_Returns404OrBadRequestWithoutCallingTheUseCase()
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);

        var response = await host.GetTestClient().GetAsync("/api/imports/layouts/abc");

        Assert.Contains(response.StatusCode, new[] { HttpStatusCode.BadRequest, HttpStatusCode.NotFound });
        Assert.Equal(0, calls.Total);
    }

    // --- List ---

    [Fact]
    public async Task List_WithoutParameters_AsksTheFirstPageOf10AndReturnsTheItemsAndTheTotal()
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls, list: _ => new PagedOutput<ImportLayoutOutput>([MakeOutput("A"), MakeOutput("B")], 12));

        var response = await host.GetTestClient().GetAsync("/api/imports/layouts");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(new PageInput(1, 10), Assert.Single(calls.Listed));
        var json = await ReadJsonAsync(response);
        Assert.Equal(12, json["total"]!.GetValue<int>());
        Assert.Equal(["A", "B"], json["items"]!.AsArray().Select(i => i!["name"]!.GetValue<string>()));
    }

    [Fact]
    public async Task List_WithPageAndPageSize_PassesThemToTheUseCase()
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);

        var response = await host.GetTestClient().GetAsync("/api/imports/layouts?page=3&pageSize=25");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(new PageInput(3, 25), Assert.Single(calls.Listed));
    }

    [Theory]
    [InlineData("page=0")]
    [InlineData("pageSize=0")]
    [InlineData("pageSize=101")]
    [InlineData("page=abc")]
    public async Task List_PagingOutOfRange_Returns400(string query)
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);

        var response = await host.GetTestClient().GetAsync($"/api/imports/layouts?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, calls.Total);
    }

    // --- Update ---

    [Fact]
    public async Task Update_ValidBody_Returns200WithTheLayoutAndPassesTheIdAndTheInput()
    {
        var calls = new Calls();
        var output = MakeOutput("Novo nome");
        using var host = await CreateLayoutsHostAsync(calls, update: _ => output);
        var id = Guid.NewGuid();

        var response = await host.GetTestClient().PutAsync($"/api/imports/layouts/{id}", Json(With(ValidLayoutJson, "name", "Novo nome")));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var (receivedId, input) = Assert.Single(calls.Updated);
        Assert.Equal(id, receivedId);
        Assert.Equal("Novo nome", input.Name);
        Assert.Equal(3, input.Reading.Fields!.Count);
        Assert.Equal("Novo nome", (await ReadJsonAsync(response))["name"]!.GetValue<string>());
    }

    [Theory]
    [InlineData("Layout de importação não encontrado.")]
    [InlineData("Categoria não encontrada.")]
    [InlineData("Conta não encontrada.")]
    public async Task Update_NotFound_Returns404(string message)
    {
        using var host = await CreateLayoutsHostAsync(new Calls(), update: _ => throw new NotFoundException(message));

        var response = await host.GetTestClient().PutAsync($"/api/imports/layouts/{Guid.NewGuid()}", Json(ValidLayoutJson));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(message, (await ReadProblemAsync(response)).Detail);
    }

    [Fact]
    public async Task Update_FormatChange_Returns400WithTheDetail()
    {
        using var host = await CreateLayoutsHostAsync(new Calls(), update: _ => throw new DomainException("O formato de um layout não pode ser alterado."));

        var response = await host.GetTestClient().PutAsync($"/api/imports/layouts/{Guid.NewGuid()}", Json(ValidLayoutJson));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O formato de um layout não pode ser alterado.", (await ReadProblemAsync(response)).Detail);
    }

    [Theory]
    [InlineData("reading")]
    [InlineData("reading/format")]
    [InlineData("reading/hasHeader")]
    public async Task Update_MissingRequiredProperty_Returns400AndDoesNotCallTheUseCase(string path)
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);

        var response = await host.GetTestClient().PutAsync($"/api/imports/layouts/{Guid.NewGuid()}", Json(Without(ValidLayoutJson, path)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, calls.Total);
    }

    [Fact]
    public async Task Update_DestinationAsNumber_Returns400()
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);

        var response = await host.GetTestClient().PutAsync($"/api/imports/layouts/{Guid.NewGuid()}", Json(With(ValidLayoutJson, "reading/fields/0/destination", JsonValue.Create(7))));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, calls.Total);
    }

    // --- Delete ---

    [Fact]
    public async Task Delete_ExistingLayout_Returns204()
    {
        var calls = new Calls();
        using var host = await CreateLayoutsHostAsync(calls);
        var id = Guid.NewGuid();

        var response = await host.GetTestClient().DeleteAsync($"/api/imports/layouts/{id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(id, Assert.Single(calls.Deleted));
    }

    [Fact]
    public async Task Delete_UnknownLayout_Returns404()
    {
        using var host = await CreateLayoutsHostAsync(new Calls(), delete: _ => throw new NotFoundException("Layout de importação não encontrado."));

        var response = await host.GetTestClient().DeleteAsync($"/api/imports/layouts/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("Layout de importação não encontrado.", (await ReadProblemAsync(response)).Detail);
    }

    // --- Limits ---

    [Theory]
    [InlineData("POST", "api/imports/layouts", 64L * 1024)]
    [InlineData("PUT", "api/imports/layouts/{id}", 64L * 1024)]
    [InlineData("GET", "api/imports/layouts", null)]
    [InlineData("GET", "api/imports/layouts/{id}", null)]
    [InlineData("DELETE", "api/imports/layouts/{id}", null)]
    public async Task RequestBodyLimit_OnlyThePostAndPutHaveTheLimitOf64KB(string method, string route, long? limit)
    {
        using var host = await CreateLayoutsHostAsync(new Calls());

        var endpoint = host.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .Single(e => e.RoutePattern.RawText == route && e.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods.Contains(method));

        Assert.Equal(limit, endpoint.Metadata.GetMetadata<IRequestSizeLimitMetadata>()?.MaxRequestBodySize);
    }

    private sealed class FakeCreate(Func<ImportLayoutInput, ImportLayoutOutput> handler) : ICreateImportLayoutUseCase
    {
        public Task<ImportLayoutOutput> Execute(ImportLayoutInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeUpdate(Func<(Guid Id, ImportLayoutInput Input), ImportLayoutOutput> handler) : IUpdateImportLayoutUseCase
    {
        public Task<ImportLayoutOutput> Execute((Guid Id, ImportLayoutInput Input) input) => Task.FromResult(handler(input));
    }

    private sealed class FakeGet(Func<Guid, ImportLayoutOutput> handler) : IGetImportLayoutUseCase
    {
        public Task<ImportLayoutOutput> Execute(Guid input) => Task.FromResult(handler(input));
    }

    private sealed class FakeDelete(Action<Guid> handler) : IDeleteImportLayoutUseCase
    {
        public Task Execute(Guid input)
        {
            handler(input);
            return Task.CompletedTask;
        }
    }

    private sealed class FakeList(Func<PageInput, PagedOutput<ImportLayoutOutput>> handler) : IListImportLayoutsUseCase
    {
        public Task<PagedOutput<ImportLayoutOutput>> Execute(PageInput input) => Task.FromResult(handler(input));
    }
}
