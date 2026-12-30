using System.ComponentModel.DataAnnotations;
using System.Net;
using System.Reflection;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Denarius.Application;
using Denarius.Application.Accounts.List;
using Denarius.Application.Categories.List;
using Denarius.Application.Imports.Layouts.List;
using Denarius.Application.Shared;
using Denarius.Application.Transactions.List;
using Denarius.WebAPI.Binding;
using Denarius.WebAPI.Controllers;
using Denarius.WebAPI.Middleware;
using Denarius.WebAPI.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ApplicationParts;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using DomainAccounts = Denarius.Domain.Accounts;
using DomainCategories = Denarius.Domain.Categories;
using DomainImports = Denarius.Domain.Imports;
using DomainShared = Denarius.Domain.Shared;
using DomainTransactions = Denarius.Domain.Transactions;
using static Denarius.WebAPI.Tests.Imports.ImportsTestSupport;

namespace Denarius.WebAPI.Tests.Binding;

/// <summary>
/// A request that cannot be accepted: the reasons come in Portuguese in <c>detail</c> and, for what could not be read, by field in
/// <c>errors</c>, with nothing of the server nor of what was sent.
/// </summary>
public class InvalidRequestTests
{
    private const string InvalidJson = "O JSON enviado é inválido ou está incompleto.";
    private const string NoBody = "Envie os dados em JSON.";

    private static readonly string Id = Guid.NewGuid().ToString();

    private static string InvalidField(string field) => $"O campo {field} é inválido ou está incompleto.";

    private static string InvalidParameter(string parameter) => $"O parâmetro {parameter} é inválido.";

    /// <summary>Stands for every use case: it keeps what reached it, and answers that it was reached.</summary>
    public class UnusedUseCase : DispatchProxy
    {
        public const string Reached = "O caso de uso foi chamado.";

        public List<object> Inputs { get; set; } = [];

        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
        {
            Inputs.Add(args![0]!);
            throw new AppException(Reached);
        }
    }

    /// <summary>A repository with at most one saved entity, which any id finds. Nothing is written.</summary>
    public class SavedRepository : DispatchProxy
    {
        public object? Saved { get; set; }

        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args) => targetMethod!.Name switch
        {
            "GetByIdAsync" => FromResult(targetMethod, Saved),
            "ExistsAsync" => FromResult(targetMethod, Saved is not null),
            _ => throw new InvalidOperationException($"{targetMethod.Name} must not be called.")
        };

        private static object? FromResult(MethodInfo method, object? value) =>
            typeof(Task).GetMethod(nameof(Task.FromResult))!.MakeGenericMethod(method.ReturnType.GetGenericArguments()).Invoke(null, [value]);
    }

    /// <summary>
    /// A validation attribute with no message of its own, which no input of the API has. Nested, so MVC does not discover it in the
    /// other hosts of this assembly; <see cref="OnlyValidationTestController"/> adds it here.
    /// </summary>
    [ApiController]
    [Route("api/validationTest")]
    public class ValidationTestController : ControllerBase
    {
        [HttpGet]
        public IActionResult Get([FromQuery][StringLength(3)] string? code, [FromQuery][Range(2, 4)] int size = 2) => Ok();
    }

    private class OnlyValidationTestController : IApplicationFeatureProvider<ControllerFeature>
    {
        public void PopulateFeature(IEnumerable<ApplicationPart> parts, ControllerFeature feature) =>
            feature.Controllers.Add(typeof(ValidationTestController).GetTypeInfo());
    }

    private record Answer(HttpStatusCode Status, string Text, string? Title, string? Detail, Dictionary<string, string[]>? Errors);

    private static async Task<IHost> CreateHostAsync(Action<IServiceCollection> configure, Action<IMvcBuilder>? controllers = null) =>
        await new HostBuilder()
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    configure(services);
                    services.AddErrorHandling();
                    var mvc = services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries())
                        .UseInvalidRequestAnswers()
                        .AddApplicationPart(typeof(AccountsController).Assembly);
                    controllers?.Invoke(mvc);
                });
                webHost.Configure(app =>
                {
                    app.UseExceptionHandler();
                    app.UseRouting();
                    app.UseEndpoints(endpoints => endpoints.MapControllers());
                });
            })
            .StartAsync();

    private static Task<IHost> CreateUnusedHostAsync(List<object>? inputs = null) =>
        CreateHostAsync(services =>
        {
            foreach (var useCase in typeof(DependencyInjection).Assembly.GetExportedTypes().Where(t => t is { IsInterface: true, IsGenericType: false } && t.Name.EndsWith("UseCase")))
                services.AddSingleton(useCase, _ =>
                {
                    var proxy = DispatchProxy.Create(useCase, typeof(UnusedUseCase));
                    ((UnusedUseCase)proxy).Inputs = inputs ?? [];
                    return proxy;
                });
        });

    /// <summary>The real use cases, over repositories that find the given entities and write nothing.</summary>
    private static Task<IHost> CreateRealHostAsync(
        DomainAccounts.Account? account = null,
        DomainCategories.Category? category = null,
        DomainTransactions.Transaction? transaction = null,
        DomainImports.ImportLayout? layout = null) =>
        CreateHostAsync(services =>
        {
            services.AddApplication();
            AddRepository<DomainAccounts.IAccountRepository>(services, account);
            AddRepository<DomainCategories.ICategoryRepository>(services, category);
            AddRepository<DomainTransactions.ITransactionRepository>(services, transaction);
            AddRepository<DomainImports.IImportLayoutRepository>(services, layout);
            services.AddScoped(_ => DispatchProxy.Create<IAccountQueries, SavedRepository>());
            services.AddScoped(_ => DispatchProxy.Create<ICategoryQueries, SavedRepository>());
            services.AddScoped(_ => DispatchProxy.Create<ITransactionQueries, SavedRepository>());
            services.AddScoped(_ => DispatchProxy.Create<IImportLayoutQueries, SavedRepository>());
            services.AddScoped(_ => DispatchProxy.Create<DomainShared.IUnitOfWork, SavedRepository>());
        });

    private static void AddRepository<T>(IServiceCollection services, object? saved) where T : class =>
        services.AddScoped(_ =>
        {
            var repository = DispatchProxy.Create<T, SavedRepository>();
            ((SavedRepository)(object)repository).Saved = saved;
            return repository;
        });

    private static DomainAccounts.Account SomeAccount => new(new DomainShared.Name("Carteira"), new DomainShared.Color("#FF0000"));

    private static DomainCategories.Category SomeCategory => new(new DomainShared.Name("Mercado"), new DomainShared.Color("#FF0000"));

    private static DomainTransactions.Transaction SomeTransaction =>
        new(new DomainShared.Description("Compras"), new DateOnly(2026, 9, 15), new DomainShared.Money(10m), Guid.NewGuid(), Guid.NewGuid());

    private static DomainImports.ImportLayout SomeLayout => new DomainImports.DelimitedTextImportLayout(
        new DomainShared.Name("Extrato"), null, null,
        new DomainImports.DelimitedTextReading(";", 3, 0, false, false,
        [
            new DomainImports.ImportLayoutField(1, DomainImports.ImportFieldDestination.Date, DomainImports.ImportDateFormat.DayMonthYear),
            new DomainImports.ImportLayoutField(2, DomainImports.ImportFieldDestination.Description),
            new DomainImports.ImportLayoutField(3, DomainImports.ImportFieldDestination.Value, valueFormat: DomainImports.ImportValueFormat.CommaDecimal)
        ]));

    private static async Task<Answer> SendAsync(IHost host, string method, string route, HttpContent? content = null)
    {
        using var request = new HttpRequestMessage(new HttpMethod(method), route) { Content = content };
        using var response = await host.GetTestClient().SendAsync(request);
        var text = await response.Content.ReadAsStringAsync();
        var json = text.Length > 0 ? JsonNode.Parse(text) : null;

        return new Answer(
            response.StatusCode,
            text,
            (string?)json?["title"],
            (string?)json?["detail"],
            json?["errors"]?.AsObject().ToDictionary(e => e.Key, e => e.Value!.AsArray().Select(m => (string)m!).ToArray()));
    }

    private static Task<Answer> SendJsonAsync(IHost host, string method, string route, string body) =>
        SendAsync(host, method, route, new StringContent(body, Encoding.UTF8, "application/json"));

    private static MultipartFormDataContent Form(string? reading)
    {
        var form = new MultipartFormDataContent { { new ByteArrayContent("a;b;c"u8.ToArray()), "file", "extrato.txt" } };
        if (reading is not null)
            form.Add(new StringContent(reading), "reading");
        return form;
    }

    /// <summary>What every refusal has: the status, the title and nothing of the server or of the framework.</summary>
    private static void AssertRefusal(Answer answer)
    {
        Assert.Equal(HttpStatusCode.BadRequest, answer.Status);
        Assert.Equal("Bad Request", answer.Title);
        Assert.NotNull(answer.Detail);
        Assert.DoesNotContain("Denarius", answer.Text);
        Assert.DoesNotContain("System.", answer.Text);

        var messages = (answer.Errors?.Values.SelectMany(m => m) ?? []).Append(answer.Detail);
        foreach (var message in messages)
        {
            Assert.DoesNotContain("$", message);
            Assert.DoesNotContain("input", message);
            Assert.DoesNotMatch(new Regex(@"\b(The|A non-empty|is not|required|invalid|must|could|converted|request|body)\b"), message);
        }

        foreach (var key in answer.Errors?.Keys ?? Enumerable.Empty<string>())
        {
            Assert.NotEqual("", key);
            Assert.NotEqual("input", key);
            Assert.DoesNotContain("$", key);
        }
    }

    /// <summary>A refusal of what could not be read: each reason by its name in <c>errors</c>, and all of them in <c>detail</c>.</summary>
    private static void AssertFields(Answer answer, params (string Field, string Message)[] expected)
    {
        AssertRefusal(answer);
        Assert.NotNull(answer.Errors);
        Assert.Equal(expected.Select(e => e.Field).Order(), answer.Errors.Keys.Order());
        foreach (var (field, message) in expected)
        {
            Assert.Equal([message], answer.Errors[field]);
            Assert.Contains(message, answer.Detail);
        }

        // The reasons and one space between them, and nothing else.
        Assert.Equal(expected.Sum(e => e.Message.Length) + expected.Length - 1, answer.Detail!.Length);
    }

    /// <summary>A refusal that only <c>detail</c> explains.</summary>
    private static void AssertDetail(Answer answer, string detail)
    {
        AssertRefusal(answer);
        Assert.Equal(detail, answer.Detail);
        Assert.Null(answer.Errors);
    }

    // --- The body ---

    [Theory]
    [InlineData("api/accounts", """{"name":1}""", "name")]
    [InlineData("api/accounts", """{"name":"Cart""", "name")]
    [InlineData("api/transactions", """{"date":"segredo"}""", "date")]
    [InlineData("api/transactions", """{"categoryId":"segredo"}""", "categoryId")]
    [InlineData("api/transactions", """{"value":null}""", "value")]
    [InlineData("api/transactions", """{"value":"10.5"}""", "value")]
    [InlineData("api/transactions/batch", """{"items":[{"value":1},{"value":"segredo"},{"value":"outro"}]}""", "items[1].value")]
    [InlineData("api/transactions/batch", """{"items":[{"value":"10.5"}]}""", "items[0].value")]
    [InlineData("api/transactions/batch/delete", """{"ids":[1]}""", "ids[0]")]
    [InlineData("api/imports/layouts", """{"name":"Banco","reading":{}}""", "reading")]
    [InlineData("api/imports/layouts", """{"name":"Banco","reading":{"format":"segredo"}}""", "reading.format")]
    [InlineData("api/imports/layouts", """{"name":"Banco","reading":{"format":"delimitedText","delimitedText":{"separator":";","columnCount":3},"hasHeader":true,"invertSign":false,"fields":[]}}""", "reading")]
    [InlineData("api/imports/layouts", """{"name":"Banco","reading":{"format":"delimitedText","delimitedText":{"separator":";","columnCount":"3"}}}""", "reading.delimitedText.columnCount")]
    [InlineData("api/imports/layouts", """{"name":"Banco","reading":{"fields":[{"position":"1"}]}}""", "reading.fields[0].position")]
    public async Task FieldThatCannotBeRead_IsNamed(string route, string body, string field)
    {
        using var host = await CreateUnusedHostAsync();

        var answer = await SendJsonAsync(host, "POST", route, body);

        AssertFields(answer, (field, InvalidField(field)));
        Assert.DoesNotContain("segredo", answer.Text);
        Assert.DoesNotContain("10.5", answer.Text);
    }

    [Theory]
    [InlineData("[1]")]
    [InlineData("1")]
    [InlineData("\"segredo\"")]
    [InlineData("segredo")]
    [InlineData("{")]
    [InlineData("""{"a b":{"c""")]
    [InlineData("""{"segredo-123":x}""")]
    public async Task BodyWithNoFieldToName_AnswersThatTheJsonIsInvalid(string body)
    {
        using var host = await CreateUnusedHostAsync();

        var answer = await SendJsonAsync(host, "POST", "api/accounts", body);

        AssertDetail(answer, InvalidJson);
        Assert.DoesNotContain("segredo", answer.Text);
        Assert.DoesNotContain("a b", answer.Text);
    }

    [Theory]
    [InlineData("")]
    [InlineData("null")]
    public async Task EmptyBody_AsksForTheData(string body)
    {
        using var host = await CreateUnusedHostAsync();

        AssertDetail(await SendJsonAsync(host, "POST", "api/accounts", body), NoBody);
    }

    [Fact]
    public async Task EveryEndpointWithAJsonBody_RefusesWhatIsNotAnObjectAndAnEmptyBody()
    {
        using var host = await CreateUnusedHostAsync();
        var endpoints = host.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>()
            .Where(e => e.Metadata.GetMetadata<ControllerActionDescriptor>()!.Parameters.Any(p => p.BindingInfo?.BindingSource == BindingSource.Body))
            .Select(e => (Method: e.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods.Single(), Route: e.RoutePattern.RawText!.Replace("{id}", Id)))
            .ToList();

        Assert.NotEmpty(endpoints);
        foreach (var (method, route) in endpoints)
        {
            AssertDetail(await SendJsonAsync(host, method, route, "[1]"), InvalidJson);
            AssertDetail(await SendJsonAsync(host, method, route, ""), NoBody);
        }
    }

    // --- The parameters ---

    [Theory]
    [InlineData("DELETE", "api/transactions/segredo", "id")]
    [InlineData("GET", "api/imports/layouts/segredo", "id")]
    [InlineData("GET", "api/reports/summary?month=2026-13", "month")]
    [InlineData("GET", "api/accounts?asc=segredo", "asc")]
    [InlineData("GET", "api/accounts?orderBy=segredo", "orderBy")]
    [InlineData("GET", "api/transactions?categoryId=segredo", "categoryId")]
    [InlineData("GET", "api/reports/incomeVsExpense?months=segredo", "months")]
    [InlineData("GET", "api/accounts?page=2147483648", "page")]
    [InlineData("GET", "api/accounts?page=", "page")]
    [InlineData("GET", "api/accounts?asc=", "asc")]
    public async Task ParameterThatCannotBeRead_IsNamed(string method, string route, string parameter)
    {
        using var host = await CreateUnusedHostAsync();

        var answer = await SendAsync(host, method, route);

        AssertFields(answer, (parameter, InvalidParameter(parameter)));
        Assert.DoesNotContain("segredo", answer.Text);
        Assert.DoesNotContain("2026-13", answer.Text);
        Assert.DoesNotContain("2147483648", answer.Text);
    }

    [Theory]
    [InlineData("api/accounts?pageSize=101", "pageSize", "1 a 100")]
    [InlineData("api/categories?pageSize=0", "pageSize", "1 a 100")]
    [InlineData("api/transactions?page=0", "page", "1 a 2147483647")]
    [InlineData("api/reports/incomeVsExpense?months=25", "months", "1 a 24")]
    public async Task ParameterOutOfRange_AnswersTheRange(string route, string parameter, string range)
    {
        using var host = await CreateUnusedHostAsync();

        var answer = await SendAsync(host, "GET", route);

        AssertFields(answer, (parameter, $"O parâmetro {parameter} deve ser de {range}."));
    }

    [Theory]
    [InlineData("?deleteTransactions=", "deleteTransactions")]
    [InlineData("?moveTransactionsTo=", "moveTransactionsTo")]
    public async Task ChoiceOfADeletionWithoutAValue_KeepsItsMessage(string query, string parameter)
    {
        using var host = await CreateUnusedHostAsync();

        var answer = await SendAsync(host, "DELETE", $"api/accounts/{Id}{query}");

        AssertFields(answer, (parameter, $"Informe um só valor em {parameter}."));
    }

    [Fact]
    public async Task EmptyOrRepeatedParameterThatIsAccepted_KeepsItsEffect()
    {
        var inputs = new List<object>();
        using var host = await CreateUnusedHostAsync(inputs);

        var answer = await SendAsync(host, "GET", "api/accounts?page=2&page=segredo&name=&withTransaction=&dateRef=");

        AssertDetail(answer, UnusedUseCase.Reached);
        var input = Assert.IsType<Application.Accounts.List.ListAccountsInput>(Assert.Single(inputs));
        Assert.Equal(2, input.Page);
        Assert.Null(input.Name);
        Assert.Null(input.WithTransaction);
        Assert.Null(input.DateRef);
    }

    [Fact]
    public async Task TwoInvalidParameters_AnswerBothReasons()
    {
        using var host = await CreateUnusedHostAsync();

        var answer = await SendAsync(host, "GET", "api/accounts?pageSize=101&asc=segredo");

        AssertFields(answer, ("pageSize", "O parâmetro pageSize deve ser de 1 a 100."), ("asc", InvalidParameter("asc")));
    }

    [Fact]
    public async Task InvalidIdAndBody_AnswerBothReasons()
    {
        using var host = await CreateUnusedHostAsync();

        var answer = await SendJsonAsync(host, "PUT", "api/accounts/segredo", """{"name":1}""");

        AssertFields(answer, ("id", InvalidParameter("id")), ("name", InvalidField("name")));
        Assert.DoesNotContain("segredo", answer.Text);
    }

    // The id of the route and a property of the body with its name are one field in the answer.
    [Fact]
    public async Task TwoReasonsOfTheSameField_ComeTogether()
    {
        using var host = await CreateUnusedHostAsync();

        var answer = await SendJsonAsync(host, "PUT", "api/accounts/segredo", """{"id":"x""");

        AssertRefusal(answer);
        var (field, reasons) = Assert.Single(answer.Errors!);
        Assert.Equal("id", field);
        Assert.Equal(new[] { InvalidParameter("id"), InvalidField("id") }.Order(), reasons.Order());
        Assert.Equal(string.Join(' ', reasons), answer.Detail);
    }

    [Theory]
    [InlineData("code=segredo", "code", "O parâmetro code é inválido.")]
    [InlineData("size=5", "size", "O parâmetro size deve ser de 2 a 4.")]
    public async Task ValidationAttributeWithNoMessage_AnswersInPortuguese(string query, string parameter, string message)
    {
        using var host = await CreateHostAsync(_ => { }, mvc => mvc.ConfigureApplicationPartManager(manager =>
        {
            manager.ApplicationParts.Clear();
            manager.FeatureProviders.Clear();
            manager.FeatureProviders.Add(new OnlyValidationTestController());
        }));

        var answer = await SendAsync(host, "GET", $"api/validationTest?{query}");

        AssertFields(answer, (parameter, message));
    }

    // --- The form ---

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("null")]
    public async Task FormWithoutReading_AnswersThatItIsRequired(string? reading)
    {
        using var host = await CreateUnusedHostAsync();

        var answer = await SendAsync(host, "POST", "api/imports/preview", Form(reading));

        AssertFields(answer, ("reading", "O campo reading é obrigatório."));
    }

    [Theory]
    [InlineData("segredo", "reading")]
    [InlineData("[1]", "reading")]
    [InlineData("{}", "reading")]
    [InlineData("""{"a b":{"c""", "reading")]
    [InlineData("""{"format":"delimitedText","delimitedText":{"separator":";","columnCount":"3"}}""", "reading.delimitedText.columnCount")]
    [InlineData("""{"segredo-123":x}""", "reading")]
    public async Task ReadingThatCannotBeRead_NamesTheField(string reading, string field)
    {
        using var host = await CreateUnusedHostAsync();

        var answer = await SendAsync(host, "POST", "api/imports/preview", Form(reading));

        AssertFields(answer, (field, InvalidField(field)));
        Assert.DoesNotContain("segredo", answer.Text);
        Assert.DoesNotContain("a b", answer.Text);
    }

    // The MVC tries to read a form in every endpoint, and its text about the failure repeats what was sent.
    [Theory]
    [InlineData("GET", "api/accounts", "multipart/form-data")]
    [InlineData("GET", "api/accounts", "multipart/form-data; boundary=a")]
    [InlineData("DELETE", "api/transactions/{id}", "multipart/form-data; boundary=a")]
    [InlineData("POST", "api/accounts", "multipart/form-data; boundary=a")]
    public async Task FormThatCannotBeReadWhereNoneIsExpected_AnswersThatItIsInvalid(string method, string route, string contentType)
    {
        using var host = await CreateUnusedHostAsync();
        var content = new ByteArrayContent("--a\r\nsegredo"u8.ToArray());
        content.Headers.TryAddWithoutValidation("Content-Type", contentType);

        var answer = await SendAsync(host, method, route.Replace("{id}", Id), content);

        AssertDetail(answer, "O formulário enviado é inválido.");
        Assert.DoesNotContain("segredo", answer.Text);
    }

    [Fact]
    public async Task InvalidAccountAndReadingOfTheForm_AnswerBothReasons()
    {
        using var host = await CreateUnusedHostAsync();
        var form = Form("{}");
        form.Add(new StringContent("segredo"), "accountId");

        var answer = await SendAsync(host, "POST", "api/imports/preview", form);

        AssertFields(answer, ("reading", InvalidField("reading")), ("accountId", InvalidParameter("accountId")));
        Assert.DoesNotContain("segredo", answer.Text);
    }

    // --- What reaches the use case ---

    [Theory]
    [InlineData("api/accounts", """{"color":"#FF0000"}""", "O nome não pode ser vazio.")]
    [InlineData("api/accounts", """{"name":null,"color":"#FF0000"}""", "O nome não pode ser vazio.")]
    [InlineData("api/accounts", """{"name":"Carteira"}""", "A cor não pode ser vazia.")]
    [InlineData("api/accounts", "{}", "O nome não pode ser vazio.")]
    [InlineData("api/categories", """{"color":"#FF0000"}""", "O nome não pode ser vazio.")]
    [InlineData("api/categories", """{"name":"Mercado","color":null}""", "A cor não pode ser vazia.")]
    public async Task CreateWithoutARequiredText_AnswersTheReasonOfTheRule(string route, string body, string detail)
    {
        using var host = await CreateRealHostAsync();

        AssertDetail(await SendJsonAsync(host, "POST", route, body), detail);
    }

    [Theory]
    [InlineData("api/accounts", """{"color":"#FF0000"}""", "O nome não pode ser vazio.")]
    [InlineData("api/accounts", """{"name":"Carteira","color":null}""", "A cor não pode ser vazia.")]
    [InlineData("api/categories", """{"color":"#FF0000"}""", "O nome não pode ser vazio.")]
    [InlineData("api/categories", """{"name":"Mercado"}""", "A cor não pode ser vazia.")]
    public async Task UpdateWithoutARequiredText_AnswersTheReasonOfTheRule(string route, string body, string detail)
    {
        using var host = await CreateRealHostAsync(SomeAccount, SomeCategory);

        AssertDetail(await SendJsonAsync(host, "PUT", $"{route}/{Id}", body), detail);
    }

    [Theory]
    [InlineData("POST", "api/transactions", "")]
    [InlineData("POST", "api/transactions", ""","description":null""")]
    [InlineData("PUT", "api/transactions/{id}", "")]
    [InlineData("PUT", "api/transactions/{id}", ""","description":null""")]
    public async Task TransactionWithoutDescription_AnswersTheReasonOfTheRule(string method, string route, string description)
    {
        using var host = await CreateRealHostAsync(SomeAccount, SomeCategory, SomeTransaction);
        var body = $$"""{"date":"2026-09-15","value":10,"categoryId":"{{Id}}","accountId":"{{Id}}"{{description}}}""";

        AssertDetail(await SendJsonAsync(host, method, route.Replace("{id}", Id), body), "A descrição da transação é obrigatória.");
    }

    [Theory]
    [InlineData("POST", "api/imports/layouts", "name", "O nome não pode ser vazio.")]
    [InlineData("PUT", "api/imports/layouts/{id}", "name", "O nome não pode ser vazio.")]
    [InlineData("POST", "api/imports/layouts", "reading", "A definição da leitura é obrigatória.")]
    [InlineData("PUT", "api/imports/layouts/{id}", "reading", "A definição da leitura é obrigatória.")]
    public async Task LayoutWithoutNameOrReading_AnswersTheReasonOfTheRule(string method, string route, string property, string detail)
    {
        using var host = await CreateRealHostAsync(layout: SomeLayout);

        foreach (var body in new[] { Without(ValidLayoutJson, property), With(ValidLayoutJson, property, null) })
            AssertDetail(await SendJsonAsync(host, method, route.Replace("{id}", Id), body), detail);
    }

    [Theory]
    [InlineData("api/accounts", """{"color":"#FF0000"}""", "Conta não encontrada.")]
    [InlineData("api/categories", """{"color":"#FF0000"}""", "Categoria não encontrada.")]
    [InlineData("api/transactions", "{}", "Transação não encontrada.")]
    [InlineData("api/imports/layouts", "{}", "Layout de importação não encontrado.")]
    public async Task UpdateOfWhatDoesNotExist_Is404WithoutTheTextAnd400WhenTheBodyCannotBeRead(string route, string body, string notFound)
    {
        using var host = await CreateRealHostAsync();

        var answer = await SendJsonAsync(host, "PUT", $"{route}/{Id}", body);

        Assert.Equal(HttpStatusCode.NotFound, answer.Status);
        Assert.Equal(notFound, answer.Detail);
        AssertDetail(await SendJsonAsync(host, "PUT", $"{route}/{Id}", "[1]"), InvalidJson);
    }

    [Fact]
    public async Task LayoutWithoutReadingCitingAnUnknownCategory_Is404()
    {
        using var host = await CreateRealHostAsync();

        var answer = await SendJsonAsync(host, "POST", "api/imports/layouts", $$"""{"name":"Banco","defaultCategoryId":"{{Id}}"}""");

        Assert.Equal(HttpStatusCode.NotFound, answer.Status);
        Assert.Equal("Categoria não encontrada.", answer.Detail);
    }
}
