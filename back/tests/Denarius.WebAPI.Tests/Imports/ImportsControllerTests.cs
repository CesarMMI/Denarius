using System.Net;
using System.Net.Http.Headers;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Denarius.Application;
using Denarius.Application.Imports;
using Denarius.Application.Imports.Preview;
using Denarius.Application.Shared;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Imports;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Metadata;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using static Denarius.WebAPI.Tests.Imports.ImportsTestSupport;

namespace Denarius.WebAPI.Tests.Imports;

public class ImportsControllerTests
{
    private const int Mb = 1024 * 1024;
    private const string Route = "/api/imports/preview";
    private const string Marker = "ZQXMARKER7731";

    /// <summary>The valid definition with no ignored line, for the files of the real pipeline, whose first line is the header.</summary>
    private static readonly string RealReading = With(ValidReadingJson, "skippedLines", JsonValue.Create(0));

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private sealed record Received(byte[] File, ImportReadingInput Reading, Guid? AccountId);

    private sealed class Calls
    {
        public List<Received> Received { get; } = [];
    }

    private static Task<IHost> CreateFakeHostAsync(Calls calls, Func<PreviewImportInput, byte[], PreviewImportOutput>? handler = null) =>
        CreateHostAsync(services => services.AddSingleton<IPreviewImportUseCase>(new FakePreview(async input =>
        {
            using var copy = new MemoryStream();
            await input.File.CopyToAsync(copy);
            calls.Received.Add(new Received(copy.ToArray(), input.Reading, input.AccountId));
            return (handler ?? ((_, _) => OneLine()))(input, copy.ToArray());
        })));

    /// <summary>The real use case, with the real reader, as the API composes them; the repository is never asked (no account is sent).</summary>
    private static Task<IHost> CreateRealHostAsync(ILoggerProvider loggerProvider) =>
        CreateHostAsync(services =>
        {
            services.AddApplication();
            services.AddSingleton<IDelimitedTextReader, DelimitedTextReader>();
            services.AddScoped(_ => DispatchProxy.Create<ITransactionRepository, UnusedRepository>());
        }, loggerProvider);

    private static PreviewImportOutput OneLine() =>
        new([new ImportPreviewLineOutput(2, new DateOnly(2026, 9, 15), "Mercado", -150.75m, null, false, null)]);

    private static MultipartFormDataContent Form(string? reading = ValidReadingJson, byte[]? file = null, string? fileName = "extrato.csv", Guid? accountId = null, int files = 1)
    {
        var content = new MultipartFormDataContent("test-boundary");
        if (reading is not null)
            content.Add(new StringContent(reading, Encoding.UTF8, "application/json"), "reading");
        if (accountId is not null)
            content.Add(new StringContent(accountId.ToString()!), "accountId");
        for (var i = 0; i < files; i++)
        {
            var part = new ByteArrayContent(file ?? "data;descricao;valor\r\n15/09/2026;Mercado;-150,75\r\n"u8.ToArray());
            part.Headers.ContentType = new MediaTypeHeaderValue("text/csv");
            content.Add(part, "file", fileName ?? "extrato.csv");
        }

        return content;
    }

    private static async Task<ProblemDetails> ReadProblemAsync(HttpResponseMessage response) =>
        JsonSerializer.Deserialize<ProblemDetails>(await response.Content.ReadAsStringAsync(), JsonOptions)!;

    // --- Preview ---

    [Fact]
    public async Task Preview_ValidMultipart_Returns200WithTheLinesAndPassesTheFileAndTheDefinition()
    {
        var calls = new Calls();
        var file = "data;descricao;valor\r\n15/09/2026;Mercado;-150,75\r\n"u8.ToArray();
        using var host = await CreateFakeHostAsync(calls);

        var response = await host.GetTestClient().PostAsync(Route, Form(file: file));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var received = Assert.Single(calls.Received);
        Assert.Equal(file, received.File);
        Assert.Null(received.AccountId);
        Assert.Equal(ImportFormat.DelimitedText, received.Reading.Format);
        Assert.Equal(new DelimitedTextOptionsInput(";", 3), received.Reading.DelimitedText);
        Assert.Equal(1, received.Reading.SkippedLines);
        Assert.True(received.Reading.HasHeader);
        Assert.Equal(3, received.Reading.Fields!.Count);
        var line = JsonNode.Parse(await response.Content.ReadAsStringAsync())!["lines"]![0]!;
        Assert.Equal(2, line["line"]!.GetValue<int>());
        Assert.Equal("2026-09-15", line["date"]!.GetValue<string>());
        Assert.Equal("Mercado", line["description"]!.GetValue<string>());
        Assert.Equal(-150.75m, line["value"]!.GetValue<decimal>());
        Assert.Null(line["error"]);
        Assert.False(line["looksLikeBalance"]!.GetValue<bool>());
        Assert.Null(line["duplicateOf"]);
    }

    [Fact]
    public async Task Preview_ReturnsTheDateOfAValidLineAsADayWithNoTimeOrOffset()
    {
        using var logger = new CapturingLoggerProvider();
        using var host = await CreateRealHostAsync(logger);

        var response = await host.GetTestClient().PostAsync(Route, Form(file: "extrato\r\ndata;descricao;valor\r\n05/11/2026 10:30;Mercado;-150,75\r\n"u8.ToArray()));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var line = JsonNode.Parse(await response.Content.ReadAsStringAsync())!["lines"]![0]!;
        Assert.Equal("2026-11-05", line["date"]!.GetValue<string>());
    }

    [Fact]
    public async Task Preview_WithAccountId_PassesItToTheUseCase()
    {
        var calls = new Calls();
        var accountId = Guid.NewGuid();
        using var host = await CreateFakeHostAsync(calls);

        var response = await host.GetTestClient().PostAsync(Route, Form(accountId: accountId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(accountId, Assert.Single(calls.Received).AccountId);
    }

    [Fact]
    public async Task Preview_TheFileIsFoundWhateverItsNameTypeAndExtension()
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);
        var content = new MultipartFormDataContent("test-boundary")
        {
            { new StringContent(ValidReadingJson, Encoding.UTF8, "application/json"), "reading" },
            { new ByteArrayContent("a;b;c\r\n"u8.ToArray()), "anything", "weird.exe" }
        };

        var response = await host.GetTestClient().PostAsync(Route, content);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Single(calls.Received);
    }

    [Fact]
    public async Task Preview_UseCaseThrowsDomainException_Returns400WithTheDetail()
    {
        using var host = await CreateFakeHostAsync(new Calls(), (_, _) => throw new DomainException("O layout deve ter exatamente um campo de data."));

        var response = await host.GetTestClient().PostAsync(Route, Form());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O layout deve ter exatamente um campo de data.", (await ReadProblemAsync(response)).Detail);
    }

    [Fact]
    public async Task Preview_DefinitionWithoutDescriptionField_Returns400WithTheDetail()
    {
        using var host = await CreateRealHostAsync(new CapturingLoggerProvider());
        var reading = With(RealReading, "fields", JsonNode.Parse(FieldsWithoutDescriptionJson));

        var response = await host.GetTestClient().PostAsync(Route, Form(reading));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O layout deve ter exatamente um campo de descrição.", (await ReadProblemAsync(response)).Detail);
    }

    [Theory]
    [InlineData("O arquivo passa de 5 MB.")]
    [InlineData("O arquivo não tem transações.")]
    [InlineData("O arquivo tem mais de 2.000 transações.")]
    [InlineData("O arquivo tem aspas sem fechamento na linha 4.")]
    [InlineData("O arquivo não é um texto legível (linha 3).")]
    public async Task Preview_UseCaseThrowsAppException_Returns400WithTheDetail(string message)
    {
        using var host = await CreateFakeHostAsync(new Calls(), (_, _) => throw new AppException(message));

        var response = await host.GetTestClient().PostAsync(Route, Form());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(message, (await ReadProblemAsync(response)).Detail);
    }

    [Fact]
    public async Task Preview_UnexpectedError_Returns500WithTheGenericDetail()
    {
        using var host = await CreateFakeHostAsync(new Calls(), (_, _) => throw new InvalidOperationException("stack trace secret"));

        var response = await host.GetTestClient().PostAsync(Route, Form());

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("Ocorreu um erro inesperado.", (await ReadProblemAsync(response)).Detail);
    }

    // --- The file parts ---

    [Fact]
    public async Task Preview_NoFile_Returns400WithTheFixedMessage()
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);

        var response = await host.GetTestClient().PostAsync(Route, Form(files: 0));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Envie o arquivo.", (await ReadProblemAsync(response)).Detail);
        Assert.Empty(calls.Received);
    }

    [Fact]
    public async Task Preview_AFieldNamedFileThatIsNotAFile_Returns400WithTheFixedMessage()
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);
        var content = new MultipartFormDataContent("test-boundary")
        {
            { new StringContent(ValidReadingJson, Encoding.UTF8, "application/json"), "reading" },
            { new StringContent("a;b;c"), "file" }
        };

        var response = await host.GetTestClient().PostAsync(Route, content);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Envie o arquivo.", (await ReadProblemAsync(response)).Detail);
    }

    [Fact]
    public async Task Preview_TwoFiles_Returns400WithTheFixedMessage()
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);

        var response = await host.GetTestClient().PostAsync(Route, Form(files: 2));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Envie um só arquivo.", (await ReadProblemAsync(response)).Detail);
        Assert.Empty(calls.Received);
    }

    // --- The reading part and the account: the MVC validation ---

    [Fact]
    public async Task Preview_ReadingAbsent_Returns400AndDoesNotCallTheUseCase()
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);

        var response = await host.GetTestClient().PostAsync(Route, Form(reading: null));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("reading", (await ReadValidationAsync(response)).Errors.Keys);
        Assert.Empty(calls.Received);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("null")]
    [InlineData("{")]
    [InlineData("not json")]
    [InlineData("[]")]
    [InlineData("{\"format\":\"delimitedText\",\"skippedLines\":\"abc\",\"hasHeader\":true,\"invertSign\":false,\"fields\":[]}")]
    public async Task Preview_ReadingEmptyMalformedOrOfTheWrongType_Returns400AndDoesNotCallTheUseCase(string reading)
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);

        var response = await host.GetTestClient().PostAsync(Route, Form(reading));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.All((await ReadValidationAsync(response)).Errors.Keys, key => Assert.StartsWith("reading", key));
        Assert.Empty(calls.Received);
    }

    [Theory]
    [InlineData("format")]
    [InlineData("skippedLines")]
    [InlineData("hasHeader")]
    [InlineData("invertSign")]
    [InlineData("fields")]
    [InlineData("fields/0/position")]
    [InlineData("fields/0/destination")]
    [InlineData("delimitedText/separator")]
    [InlineData("delimitedText/columnCount")]
    public async Task Preview_ReadingMissingARequiredProperty_Returns400AndDoesNotCallTheUseCase(string path)
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);

        var response = await host.GetTestClient().PostAsync(Route, Form(Without(ValidReadingJson, path)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(calls.Received);
    }

    [Theory]
    [InlineData("format", 0)]
    [InlineData("format", "pdf")]
    [InlineData("fields/0/destination", 7)]
    [InlineData("fields/0/destination", "7")]
    [InlineData("fields/0/dateFormat", 1)]
    [InlineData("fields/2/valueFormat", 0)]
    [InlineData("fields/2/valueFormat", "other")]
    public async Task Preview_EnumThatIsNotOneOfTheNames_Returns400AndDoesNotCallTheUseCase(string path, object value)
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);
        var node = value is int number ? JsonValue.Create(number) : JsonValue.Create((string)value);

        var response = await host.GetTestClient().PostAsync(Route, Form(With(ValidReadingJson, path, node)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(calls.Received);
    }

    [Fact]
    public async Task Preview_AccountIdThatIsNotAUuid_Returns400AndDoesNotCallTheUseCase()
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);
        var content = Form();
        content.Add(new StringContent("not-a-uuid"), "accountId");

        var response = await host.GetTestClient().PostAsync(Route, content);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("accountId", (await ReadValidationAsync(response)).Errors.Keys);
        Assert.Empty(calls.Received);
    }

    // --- The form itself ---

    public static TheoryData<string> MalformedForms =>
    [
        // A part that starts and never ends.
        "--test-boundary\r\nContent-Disposition: form-data; name=\"reading\"\r\n\r\n{\"format\":",
        // A header line that is not a header.
        "--test-boundary\r\nthis is not a header\r\n\r\nvalue\r\n--test-boundary--\r\n",
        // No boundary at all.
        "just some text, no boundary"
    ];

    [Theory]
    [MemberData(nameof(MalformedForms))]
    public async Task Preview_MalformedMultipart_Returns400WithTheFixedMessageNever500(string body)
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);
        var content = new StringContent(body, Encoding.UTF8);
        content.Headers.ContentType = MediaTypeHeaderValue.Parse("multipart/form-data; boundary=test-boundary");

        var response = await host.GetTestClient().PostAsync(Route, content);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O formulário enviado é inválido.", (await ReadProblemAsync(response)).Detail);
        Assert.Empty(calls.Received);
    }

    [Fact]
    public async Task Preview_MultipartWithoutBoundary_Returns400WithTheFixedMessage()
    {
        using var host = await CreateFakeHostAsync(new Calls());
        var content = new StringContent("--x\r\n\r\n", Encoding.UTF8);
        content.Headers.ContentType = MediaTypeHeaderValue.Parse("multipart/form-data");

        var response = await host.GetTestClient().PostAsync(Route, content);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O formulário enviado é inválido.", (await ReadProblemAsync(response)).Detail);
    }

    [Fact]
    public async Task Preview_ReadingOver64KB_Returns400WithTheFixedMessage()
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);
        var padded = ValidReadingJson + new string(' ', 64 * 1024);

        var response = await host.GetTestClient().PostAsync(Route, Form(padded));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O formulário enviado é inválido.", (await ReadProblemAsync(response)).Detail);
        Assert.Empty(calls.Received);
    }

    [Theory]
    [InlineData("application/json")]
    [InlineData("application/x-www-form-urlencoded")]
    [InlineData("text/plain")]
    public async Task Preview_ContentTypeThatIsNotMultipart_Returns415(string contentType)
    {
        var calls = new Calls();
        using var host = await CreateFakeHostAsync(calls);

        var response = await host.GetTestClient().PostAsync(Route, new StringContent("reading=x", Encoding.UTF8, contentType));

        Assert.Equal(HttpStatusCode.UnsupportedMediaType, response.StatusCode);
        Assert.Empty(calls.Received);
    }

    [Fact]
    public async Task Preview_Endpoint_HasTheLimitsOfTheRequestAndOfTheForm()
    {
        using var host = await CreateFakeHostAsync(new Calls());

        var endpoint = host.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .Single(e => e.RoutePattern.RawText == "api/imports/preview");

        Assert.Equal(6L * Mb, endpoint.Metadata.GetMetadata<IRequestSizeLimitMetadata>()?.MaxRequestBodySize);
        var form = endpoint.Metadata.GetMetadata<RequestFormLimitsAttribute>();
        Assert.NotNull(form);
        Assert.Equal(6L * Mb, form.MultipartBodyLengthLimit);
        Assert.Equal(64 * 1024, form.ValueLengthLimit);
        // Over the largest request, so that no part of an upload goes to a temporary file.
        Assert.True(form.MemoryBufferThreshold > 6 * Mb);
        Assert.Equal(["multipart/form-data"], endpoint.Metadata.GetMetadata<IAcceptsMetadata>()!.ContentTypes);
    }

    // --- SC-006: nothing of the file is returned, logged or stored ---

    [Fact]
    public async Task Preview_5MBUpload_DoesNotGoToTheDisk()
    {
        var seenOnDiskWhileReading = new List<string>();
        var file = new byte[5 * Mb];
        Array.Fill(file, (byte)'a');
        var length = 0;
        using var host = await CreateHostAsync(services => services.AddSingleton<IPreviewImportUseCase>(new FakePreview(async input =>
        {
            // While the file is open: what ASP.NET buffers in the disk is deleted when the request ends.
            using var copy = new MemoryStream();
            await input.File.CopyToAsync(copy);
            length = (int)copy.Length;
            seenOnDiskWhileReading.AddRange(TestTempDirectory.Entries());
            return OneLine();
        })));

        var response = await host.GetTestClient().PostAsync(Route, Form(file: file));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(5 * Mb, length);
        Assert.Empty(seenOnDiskWhileReading);
        Assert.Empty(TestTempDirectory.Entries());
    }

    public static TheoryData<string, HttpStatusCode> FilesWithTheMarker => new()
    {
        // A line that is not valid: only its number and the reason come back.
        { $"data;descricao;valor\r\n{Marker};{Marker};{Marker}\r\n", HttpStatusCode.OK },
        { $"data;descricao;valor\r\n15/09/2026;{Marker};abc{Marker}\r\n", HttpStatusCode.OK },
        // A file that is not readable text.
        { $"data;descricao;valor\r\n15/09/2026;{Marker}\u0001;-1,00\r\n", HttpStatusCode.BadRequest },
        // Quotes that never close.
        { $"data;descricao;valor\r\n15/09/2026;\"{Marker};-1,00\r\n", HttpStatusCode.BadRequest },
        // A reading with no data lines, and one with extra columns.
        { $"data;descricao;valor\r\n", HttpStatusCode.BadRequest },
        { $"data;descricao;valor\r\n15/09/2026;{Marker};-1,00;{Marker};{Marker}\r\n", HttpStatusCode.OK }
    };

    [Theory]
    [MemberData(nameof(FilesWithTheMarker))]
    public async Task Preview_ContentOfTheFile_IsNeitherInTheResponseNorInTheLogs(string text, HttpStatusCode expected)
    {
        var logs = new CapturingLoggerProvider();
        using var host = await CreateRealHostAsync(logs);

        var response = await host.GetTestClient().PostAsync(Route, Form(RealReading, file: Encoding.UTF8.GetBytes(text), fileName: $"{Marker}-name.csv"));

        Assert.Equal(expected, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain(Marker, body);
        Assert.DoesNotContain(Marker, logs.Text);
        if (expected == HttpStatusCode.BadRequest)
            Assert.NotEmpty(logs.Entries); // the capture works: the handled exception was logged, and without the content
    }

    [Fact]
    public async Task Preview_FileOfTheWrongEncoding_IsNeitherInTheResponseNorInTheLogs()
    {
        var logs = new CapturingLoggerProvider();
        using var host = await CreateRealHostAsync(logs);
        // Windows-1252 bytes that are not UTF-8, and one byte with no character (0x81).
        var bytes = Encoding.Latin1.GetBytes($"data;descricao;valor\r\n15/09/2026;{Marker}\u0081 ação;-1,00\r\n");

        var response = await host.GetTestClient().PostAsync(Route, Form(RealReading, file: bytes, fileName: $"{Marker}.csv"));

        Assert.DoesNotContain(Marker, await response.Content.ReadAsStringAsync());
        Assert.DoesNotContain(Marker, logs.Text);
        Assert.NotEqual(HttpStatusCode.InternalServerError, response.StatusCode);
    }

    [Fact]
    public async Task Preview_RealUseCase_ReadsTheFileAndReturnsTheLinesWithoutTheFileName()
    {
        var logs = new CapturingLoggerProvider();
        using var host = await CreateRealHostAsync(logs);
        var file = "data;descricao;valor\r\n15/09/2026;Mercado;-150,75\r\n16/09/2026;SALDO;10,00\r\n"u8.ToArray();

        var response = await host.GetTestClient().PostAsync(Route, Form(RealReading, file: file, fileName: $"{Marker}.csv"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain(Marker, body);
        var lines = JsonNode.Parse(body)!["lines"]!.AsArray();
        Assert.Equal(2, lines.Count);
        Assert.Equal(["Mercado", "SALDO"], lines.Select(l => l!["description"]!.GetValue<string>()));
        Assert.Equal([false, true], lines.Select(l => l!["looksLikeBalance"]!.GetValue<bool>()));
        Assert.DoesNotContain(Marker, logs.Text);
    }

    [Fact]
    public async Task Preview_RealUseCase_ReturnsABlankDescriptionAsAnInvalidLine()
    {
        using var host = await CreateRealHostAsync(new CapturingLoggerProvider());
        var file = "data;descricao;valor\r\n05/11/2026;;-42,90\r\n05/11/2026;   ;-10,00\r\n05/11/2026;\"\r\n\";-5,00\r\n"u8.ToArray();

        var response = await host.GetTestClient().PostAsync(Route, Form(RealReading, file: file));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var lines = JsonNode.Parse(await response.Content.ReadAsStringAsync())!["lines"]!.AsArray();
        Assert.Equal(3, lines.Count);
        Assert.All(lines, line =>
        {
            Assert.Equal("A descrição da transação é obrigatória.", line!["error"]!.GetValue<string>());
            Assert.Null(line["description"]);
            Assert.Null(line["date"]);
            Assert.Null(line["value"]);
        });
    }

    [Fact]
    public async Task Preview_RealUseCase_QuotesThatJoinLines_GiveOneInvalidLineAndTheOthersFollow()
    {
        using var host = await CreateRealHostAsync(new CapturingLoggerProvider());
        var file = "data;descricao;valor\r\n05/11/2026;\"BAR A;-1,00\r\n06/11/2026;PAO;-2,00\r\n07/11/2026;\"BAR B;-3,00\r\n08/11/2026;CAFE;-4,00\r\n"u8.ToArray();

        var response = await host.GetTestClient().PostAsync(Route, Form(RealReading, file: file));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var lines = JsonNode.Parse(await response.Content.ReadAsStringAsync())!["lines"]!.AsArray();
        Assert.Equal([2, 5], lines.Select(l => l!["line"]!.GetValue<int>()));
        Assert.Equal("Aspas sem par juntaram as linhas 2 a 4.", lines[0]!["error"]!.GetValue<string>());
        Assert.Null(lines[0]!["value"]);
        Assert.Null(lines[1]!["error"]);
        Assert.Equal(-4.00m, lines[1]!["value"]!.GetValue<decimal>());
    }

    [Fact]
    public async Task Preview_RealUseCase_QuotesThatJoinColumns_DoNotGiveTheValueOfAnotherColumn()
    {
        using var host = await CreateRealHostAsync(new CapturingLoggerProvider());
        var reading = RealReading.Replace("\"columnCount\":3", "\"columnCount\":4");
        Assert.NotEqual(RealReading, reading);
        var file = "data;descricao;valor;saldo\r\n05/11/2026;\"BAR A;\"-1,00\";\"100,00\"\r\n"u8.ToArray();

        var response = await host.GetTestClient().PostAsync(Route, Form(reading, file: file));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var line = Assert.Single(JsonNode.Parse(await response.Content.ReadAsStringAsync())!["lines"]!.AsArray());
        Assert.Equal("Aspas sem par juntaram colunas desta linha.", line!["error"]!.GetValue<string>());
        Assert.Null(line["value"]);
    }

    [Fact]
    public async Task Preview_RealUseCase_AWellFormedHeaderOfTwoLines_IsDiscarded()
    {
        using var host = await CreateRealHostAsync(new CapturingLoggerProvider());
        var file = "data;descricao;\"valor\r\n(R$)\"\r\n05/11/2026;PAO;-1,00\r\n"u8.ToArray();

        var response = await host.GetTestClient().PostAsync(Route, Form(RealReading, file: file));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var line = Assert.Single(JsonNode.Parse(await response.Content.ReadAsStringAsync())!["lines"]!.AsArray());
        Assert.Equal(3, line!["line"]!.GetValue<int>());
        Assert.Null(line["error"]);
    }

    private static async Task<HttpValidationProblemDetails> ReadValidationAsync(HttpResponseMessage response) =>
        JsonSerializer.Deserialize<HttpValidationProblemDetails>(await response.Content.ReadAsStringAsync())!;

    private sealed class FakePreview(Func<PreviewImportInput, Task<PreviewImportOutput>> handler) : IPreviewImportUseCase
    {
        public Task<PreviewImportOutput> Execute(PreviewImportInput input) => handler(input);
    }

    /// <summary>Stands for the repository where the code under test must not use it.</summary>
    public class UnusedRepository : DispatchProxy
    {
        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args) =>
            throw new InvalidOperationException("The repository must not be used.");
    }

    private sealed class CapturingLoggerProvider : ILoggerProvider
    {
        private readonly List<string> _entries = [];

        public IReadOnlyList<string> Entries { get { lock (_entries) return _entries.ToList(); } }

        public string Text => string.Join("\n", Entries);

        public ILogger CreateLogger(string categoryName) => new CapturingLogger(this);

        public void Dispose()
        {
        }

        private sealed class CapturingLogger(CapturingLoggerProvider provider) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

            public bool IsEnabled(LogLevel logLevel) => true;

            public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
            {
                // The message, the state (its properties are the arguments of the message) and the whole exception.
                var text = $"{formatter(state, exception)} {state} {exception}";
                lock (provider._entries)
                    provider._entries.Add(text);
            }
        }
    }
}

/// <summary>What Kestrel does when a body passes the limit of the endpoint, which the <c>TestServer</c> does not do.</summary>
public class ImportsControllerBodyLimitTests
{
    private sealed class LimitedBody(Stream inner, long limit, Exception onExceeded) : Stream
    {
        private long _read;

        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            var count = await inner.ReadAsync(buffer, cancellationToken);
            _read += count;
            if (_read > limit)
                throw onExceeded;
            return count;
        }

        public override Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken) =>
            ReadAsync(buffer.AsMemory(offset, count), cancellationToken).AsTask();

        public override int Read(byte[] buffer, int offset, int count) => throw new NotSupportedException();
        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
        public override void Flush() { }
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
    }

    private sealed class NoUseCase : IPreviewImportUseCase
    {
        public Task<PreviewImportOutput> Execute(PreviewImportInput input) => throw new InvalidOperationException("Not expected.");
    }

    private static async Task<HttpResponseMessage> PostWithBodyThatThrowsAsync(Exception onExceeded)
    {
        using var host = await CreateHostAsync(
            services => services.AddSingleton<IPreviewImportUseCase>(new NoUseCase()),
            beforeRouting: app => app.Use((context, next) =>
            {
                context.Request.Body = new LimitedBody(context.Request.Body, 1000, onExceeded);
                return next();
            }));
        var content = new MultipartFormDataContent("test-boundary")
        {
            { new StringContent(ValidReadingJson, Encoding.UTF8, "application/json"), "reading" },
            { new ByteArrayContent(new byte[5000]), "file", "extrato.csv" }
        };

        var response = await host.GetTestClient().PostAsync("/api/imports/preview", content);
        await response.Content.LoadIntoBufferAsync();
        return response;
    }

    [Fact]
    public async Task Preview_BodyOverTheRequestLimit_Returns413WithTheFixedDetail()
    {
        var response = await PostWithBodyThatThrowsAsync(new BadHttpRequestException("Request body too large.", StatusCodes.Status413PayloadTooLarge));

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        var problem = JsonSerializer.Deserialize<ProblemDetails>(await response.Content.ReadAsStringAsync())!;
        Assert.Equal("O corpo da requisição passa do tamanho permitido.", problem.Detail);
    }

    [Fact]
    public async Task Preview_BodyThatEndsEarly_Returns400WithTheFixedMessage()
    {
        var response = await PostWithBodyThatThrowsAsync(new IOException("Unexpected end of Stream."));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = JsonSerializer.Deserialize<ProblemDetails>(await response.Content.ReadAsStringAsync())!;
        Assert.Equal("O formulário enviado é inválido.", problem.Detail);
    }
}
