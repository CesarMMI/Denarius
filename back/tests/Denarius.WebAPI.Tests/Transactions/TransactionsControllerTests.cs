using System.Globalization;
using System.Net;
using System.Reflection;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Denarius.Application;
using Denarius.Application.Shared;
using Denarius.Application.Transactions;
using Denarius.Application.Transactions.CheckBatch;
using Denarius.Application.Transactions.Create;
using Denarius.Application.Transactions.CreateBatch;
using Denarius.Application.Transactions.Delete;
using Denarius.Application.Transactions.DeleteBatch;
using Denarius.Application.Transactions.List;
using Denarius.Application.Transactions.Update;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.WebAPI.Controllers;
using Denarius.WebAPI.Middleware;
using Denarius.WebAPI.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Metadata;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Denarius.WebAPI.Tests.Transactions;

public class TransactionsControllerTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private static readonly DateTime ValidDate = new(2026, 9, 15, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateOnly ValidDay = new(2026, 9, 15);

    private static Transaction MakeTransaction(string? description = "Mercado", decimal value = 150.75m, Guid? categoryId = null, Guid? accountId = null) =>
        new(new Description(description), ValidDay, new Money(value), categoryId ?? Guid.NewGuid(), accountId ?? Guid.NewGuid());

    private static async Task<IHost> CreateHostAsync(
        Func<CreateTransactionInput, CreateTransactionOutput>? create = null,
        Func<UpdateTransactionInput, UpdateTransactionOutput>? update = null,
        Action<DeleteTransactionInput>? delete = null,
        Func<ListTransactionsInput, ListTransactionsOutput>? list = null,
        Func<CreateTransactionBatchInput, CreateTransactionBatchOutput>? createBatch = null,
        Func<CheckTransactionBatchInput, CheckTransactionBatchOutput>? checkBatch = null,
        Func<DeleteTransactionBatchInput, DeleteTransactionBatchOutput>? deleteBatch = null)
    {
        var host = await new HostBuilder()
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    services.AddSingleton<ICreateTransactionUseCase>(new FakeCreateTransactionUseCase(
                        create ?? (_ => throw new InvalidOperationException("Create not configured for this test."))));
                    services.AddSingleton<IUpdateTransactionUseCase>(new FakeUpdateTransactionUseCase(
                        update ?? (_ => throw new InvalidOperationException("Update not configured for this test."))));
                    services.AddSingleton<IDeleteTransactionUseCase>(new FakeDeleteTransactionUseCase(
                        delete ?? (_ => throw new InvalidOperationException("Delete not configured for this test."))));
                    services.AddSingleton<IListTransactionsUseCase>(new FakeListTransactionsUseCase(
                        list ?? (_ => throw new InvalidOperationException("List not configured for this test."))));
                    services.AddSingleton<ICreateTransactionBatchUseCase>(new FakeCreateTransactionBatchUseCase(
                        createBatch ?? (_ => throw new InvalidOperationException("CreateBatch not configured for this test."))));
                    services.AddSingleton<ICheckTransactionBatchUseCase>(new FakeCheckTransactionBatchUseCase(
                        checkBatch ?? (_ => throw new InvalidOperationException("CheckBatch not configured for this test."))));
                    services.AddSingleton<IDeleteTransactionBatchUseCase>(new FakeDeleteTransactionBatchUseCase(
                        deleteBatch ?? (_ => throw new InvalidOperationException("DeleteBatch not configured for this test."))));
                    services.AddExceptionHandler<GlobalExceptionHandler>();
                    services.AddProblemDetails();
                    services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries()).AddApplicationPart(typeof(TransactionsController).Assembly);
                });
                webHost.Configure(app =>
                {
                    app.UseExceptionHandler();
                    app.UseRouting();
                    app.UseEndpoints(endpoints => endpoints.MapControllers());
                });
            })
            .StartAsync();

        return host;
    }

    private static async Task<TransactionResponseBody> ReadTransactionAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<TransactionResponseBody>(body, JsonOptions)!;
    }

    private static ListTransactionsOutput Paged(params ListTransactionsItemOutput[] items) => new(items, items.Length);

    private static async Task<PageBody> ReadPageAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<PageBody>(body, JsonOptions)!;
    }

    private static async Task<List<TransactionResponseBody>> ReadTransactionsAsync(HttpResponseMessage response) =>
        (await ReadPageAsync(response)).Items;

    private static async Task<ProblemDetails> ReadProblemDetailsAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<ProblemDetails>(body)!;
    }

    [Fact]
    public async Task Create_ValidInput_Returns201WithLocationHeaderAndBody()
    {
        var categoryId = Guid.NewGuid();
        var accountId = Guid.NewGuid();
        var output = new CreateTransactionOutput(MakeTransaction(categoryId: categoryId, accountId: accountId));
        CreateTransactionInput? received = null;
        using var host = await CreateHostAsync(create: input =>
        {
            received = input;
            return output;
        });
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions", new { description = "Mercado", date = ValidDate, value = 150.75m, categoryId, accountId });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal($"/api/transactions/{output.Id}", response.Headers.Location?.ToString());
        Assert.Equal("Mercado", received!.Description);
        Assert.Equal(150.75m, received.Value);
        Assert.Equal(categoryId, received.CategoryId);
        Assert.Equal(accountId, received.AccountId);
        var body = await ReadTransactionAsync(response);
        Assert.Equal(output.Id, body.Id);
        Assert.Equal(accountId, body.AccountId);
    }

    [Theory]
    [InlineData("2026-01-01", 0, 0)]
    [InlineData("2026-01-01T15:30:00", 15, 30)]
    [InlineData("2026-01-01T15:30:00Z", 15, 30)]
    [InlineData("2026-01-01T15:30:00-03:00", 15, 30)]
    [InlineData("2026-01-01T00:00:00+03:00", 0, 0)]
    public async Task Create_DateWithOrWithoutOffset_PassesTheDayAndTimeAsWritten(string date, int hour, int minute)
    {
        CreateTransactionInput? received = null;
        using var host = await CreateHostAsync(create: input =>
        {
            received = input;
            return new CreateTransactionOutput(MakeTransaction());
        });
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions", new { description = "Mercado", date, value = 150.75m, categoryId = Guid.NewGuid(), accountId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(new DateTime(2026, 1, 1, hour, minute, 0), received!.Date.DateTime);
    }

    private static Transaction TransactionOn(string day) =>
        new(new Description("Mercado"), DateOnly.ParseExact(day, "yyyy-MM-dd", CultureInfo.InvariantCulture), new Money(150.75m), Guid.NewGuid(), Guid.NewGuid());

    private static async Task<string?> ReadDateAsync(HttpResponseMessage response, params object[] path)
    {
        var node = JsonNode.Parse(await response.Content.ReadAsStringAsync())!;
        foreach (var segment in path)
            node = segment is int index ? node[index]! : node[(string)segment]!;

        return node.GetValue<string>();
    }

    [Theory]
    [InlineData("0001-01-02")]
    [InlineData("2026-11-30")]
    [InlineData("9999-12-31")]
    public async Task Create_And_Update_ReturnTheDateAsADayWithNoTimeOrOffset(string day)
    {
        using var host = await CreateHostAsync(
            create: _ => new CreateTransactionOutput(TransactionOn(day)),
            update: _ => new UpdateTransactionOutput(TransactionOn(day)));
        var client = host.GetTestClient();
        var body = new { description = "Mercado", date = day, value = 150.75m, categoryId = Guid.NewGuid(), accountId = Guid.NewGuid() };

        var created = await client.PostAsJsonAsync("/api/transactions", body);
        var updated = await client.PutAsJsonAsync($"/api/transactions/{Guid.NewGuid()}", body);

        Assert.Equal(day, await ReadDateAsync(created, "date"));
        Assert.Equal(day, await ReadDateAsync(updated, "date"));
    }

    [Fact]
    public async Task List_ReturnsTheDateAsADayWithNoTimeOrOffset()
    {
        using var host = await CreateHostAsync(list: _ => Paged(new ListTransactionsItemOutput(TransactionOn("2026-11-30"))));
        var client = host.GetTestClient();

        var response = await client.GetAsync("/api/transactions");

        Assert.Equal("2026-11-30", await ReadDateAsync(response, "items", 0, "date"));
    }

    [Theory]
    [InlineData("0001-01-02")]
    [InlineData("9999-12-31")]
    public async Task Update_WithTheDayAResponseReturned_AcceptsItBack(string day)
    {
        UpdateTransactionInput? received = null;
        using var host = await CreateHostAsync(
            list: _ => Paged(new ListTransactionsItemOutput(TransactionOn(day))),
            update: input =>
            {
                received = input;
                return new UpdateTransactionOutput(TransactionOn(day));
            });
        var client = host.GetTestClient();
        var returned = await ReadDateAsync(await client.GetAsync("/api/transactions"), "items", 0, "date");

        var response = await client.PutAsJsonAsync($"/api/transactions/{Guid.NewGuid()}", new { description = "Mercado", date = returned, value = 1m, categoryId = Guid.NewGuid(), accountId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(day, returned);
        Assert.Equal(day, received!.Date.DateTime.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
    }

    [Fact]
    public async Task Create_WithoutAccountId_PassesAnEmptyAccountToTheUseCaseAndReturnsItsError()
    {
        CreateTransactionInput? received = null;
        using var host = await CreateHostAsync(create: input =>
        {
            received = input;
            throw new DomainException("A conta da transação é obrigatória.");
        });
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions", new { description = "Mercado", date = ValidDate, value = 150.75m, categoryId = Guid.NewGuid() });

        Assert.Equal(Guid.Empty, received!.AccountId);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("A conta da transação é obrigatória.", problem.Detail);
    }

    [Fact]
    public async Task Create_WithoutCategoryId_PassesAnEmptyCategoryToTheUseCaseAndReturnsItsError()
    {
        CreateTransactionInput? received = null;
        using var host = await CreateHostAsync(create: input =>
        {
            received = input;
            throw new DomainException("A categoria da transação é obrigatória.");
        });
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions", new { description = "Mercado", date = ValidDate, value = 150.75m, accountId = Guid.NewGuid() });

        Assert.Equal(Guid.Empty, received!.CategoryId);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("A categoria da transação é obrigatória.", problem.Detail);
    }

    [Fact]
    public async Task Create_UnknownAccount_Returns404()
    {
        using var host = await CreateHostAsync(create: _ => throw new NotFoundException("Conta não encontrada."));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions", new { description = "Mercado", date = ValidDate, value = 150.75m, categoryId = Guid.NewGuid(), accountId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("Conta não encontrada.", problem.Detail);
    }

    [Fact]
    public async Task Create_UseCaseThrowsDomainException_Returns400()
    {
        using var host = await CreateHostAsync(create: _ => throw new DomainException("O valor da transação não pode ser zero."));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions", new { description = "Mercado", date = ValidDate, value = 0m, categoryId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("O valor da transação não pode ser zero.", problem.Detail);
    }

    [Fact]
    public async Task Create_UnknownCategory_Returns404()
    {
        using var host = await CreateHostAsync(create: _ => throw new NotFoundException("Categoria não encontrada."));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions", new { description = "Mercado", date = ValidDate, value = 150.75m, categoryId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("Categoria não encontrada.", problem.Detail);
    }

    [Fact]
    public async Task Update_ValidInput_Returns200WithUpdatedBody()
    {
        var id = Guid.NewGuid();
        var newCategoryId = Guid.NewGuid();
        var newAccountId = Guid.NewGuid();
        var updated = new UpdateTransactionOutput(MakeTransaction(description: "Farmácia", value: 42.5m, categoryId: newCategoryId, accountId: newAccountId));
        UpdateTransactionInput? received = null;
        using var host = await CreateHostAsync(update: request =>
        {
            received = request;
            return updated;
        });
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/transactions/{id}", new { description = "Farmacia", date = ValidDate.AddDays(1), value = 42.5m, categoryId = newCategoryId, accountId = newAccountId });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(id, received!.Id);
        Assert.Equal("Farmacia", received.Description);
        Assert.Equal(42.5m, received.Value);
        Assert.Equal(newCategoryId, received.CategoryId);
        Assert.Equal(newAccountId, received.AccountId);
        var body = await ReadTransactionAsync(response);
        Assert.Equal("Farmácia", body.Description);
        Assert.Equal(42.5m, body.Value);
        Assert.Equal(newAccountId, body.AccountId);
    }

    [Fact]
    public async Task Update_WithAnotherIdInTheBody_UsesTheOneOfTheRoute()
    {
        var id = Guid.NewGuid();
        UpdateTransactionInput? received = null;
        using var host = await CreateHostAsync(update: input =>
        {
            received = input;
            return new UpdateTransactionOutput(MakeTransaction());
        });
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/transactions/{id}", new { id = Guid.NewGuid(), date = ValidDate, value = 42.5m, categoryId = Guid.NewGuid(), accountId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(id, received!.Id);
    }

    [Fact]
    public async Task Update_UnknownTransaction_Returns404()
    {
        using var host = await CreateHostAsync(update: _ => throw new NotFoundException("Transação não encontrada."));
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/transactions/{Guid.NewGuid()}", new { description = "X", date = ValidDate, value = 1m, categoryId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Delete_ExistingTransaction_Returns204()
    {
        var id = Guid.NewGuid();
        Guid? deletedId = null;
        using var host = await CreateHostAsync(delete: input => deletedId = input.Id);
        var client = host.GetTestClient();

        var response = await client.DeleteAsync($"/api/transactions/{id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(id, deletedId);
    }

    [Fact]
    public async Task Delete_UnknownTransaction_Returns404()
    {
        using var host = await CreateHostAsync(delete: _ => throw new NotFoundException("Transação não encontrada."));
        var client = host.GetTestClient();

        var response = await client.DeleteAsync($"/api/transactions/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task List_TransactionsExist_Returns200WithArrayAndNoQueryParametersRequired()
    {
        var outputs = new[] { new ListTransactionsItemOutput(MakeTransaction(description: "A")), new ListTransactionsItemOutput(MakeTransaction(description: "B")) };
        using var host = await CreateHostAsync(list: _ => Paged(outputs));
        var client = host.GetTestClient();

        var response = await client.GetAsync("/api/transactions");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadTransactionsAsync(response);
        Assert.Equal(2, body.Count);
    }

    [Theory]
    [InlineData("orderBy=x", "orderBy")]
    [InlineData("dateRef=x", "dateRef")]
    [InlineData("categoryId=abc", "categoryId")]
    [InlineData("asc=x", "asc")]
    [InlineData("page=0", "page")]
    [InlineData("page=", "page")]
    [InlineData("page=abc", "page")]
    [InlineData("pageSize=101", "pageSize")]
    [InlineData("pageSize=abc", "pageSize")]
    public async Task List_InvalidQueryParameter_KeepsTheNameOfTheErrorOfTheContract(string query, string key)
    {
        using var host = await CreateHostAsync();
        var client = host.GetTestClient();

        var response = await client.GetAsync($"/api/transactions?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = JsonSerializer.Deserialize<ValidationProblemDetails>(await response.Content.ReadAsStringAsync())!;
        Assert.Equal([key], problem.Errors.Keys);
        Assert.All(problem.Errors[key], message => Assert.DoesNotContain("Page", message, StringComparison.Ordinal));
    }

    [Fact]
    public async Task List_NoTransactions_Returns200WithEmptyArray()
    {
        using var host = await CreateHostAsync(list: _ => Paged());
        var client = host.GetTestClient();

        var response = await client.GetAsync("/api/transactions");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadTransactionsAsync(response);
        Assert.Empty(body);
    }

    [Fact]
    public async Task List_WithQueryParameters_BindsThemAndPassesToUseCase()
    {
        var categoryId = Guid.NewGuid();
        var accountId = Guid.NewGuid();
        ListTransactionsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        var response = await client.GetAsync(
            $"/api/transactions?description=Merc&dateRef=2026-09-01&type=out&categoryId={categoryId}&accountId={accountId}&orderBy=categoryName&asc=true");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotNull(captured);
        Assert.Equal("Merc", captured!.Description);
        Assert.Equal(new DateTime(2026, 9, 1), captured.DateRef!.Value.Date);
        Assert.Equal(TransactionType.Out, captured.Type);
        Assert.Equal(categoryId, captured.CategoryId);
        Assert.Equal(accountId, captured.AccountId);
        Assert.Equal(TransactionOrderField.CategoryName, captured.OrderBy);
        Assert.True(captured.Asc);
    }

    [Theory]
    [InlineData("accountName", TransactionOrderField.AccountName)]
    [InlineData("AccountName", TransactionOrderField.AccountName)]
    [InlineData("4", TransactionOrderField.AccountName)]
    [InlineData("3", TransactionOrderField.CategoryName)]
    [InlineData("categoryName", TransactionOrderField.CategoryName)]
    [InlineData("0", TransactionOrderField.Date)]
    [InlineData("1", TransactionOrderField.Description)]
    [InlineData("2", TransactionOrderField.Value)]
    public async Task List_OrderByValue_ReachesTheUseCaseAsThatField(string orderBy, TransactionOrderField expected)
    {
        ListTransactionsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        var response = await client.GetAsync($"/api/transactions?orderBy={orderBy}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(expected, captured!.OrderBy);
    }

    [Fact]
    public async Task List_DefaultQueryParameters_OrdersByDateDescendingWithNoFilters()
    {
        ListTransactionsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        await client.GetAsync("/api/transactions");

        Assert.Null(captured!.Description);
        Assert.Null(captured.DateRef);
        Assert.Equal(TransactionType.All, captured.Type);
        Assert.Null(captured.CategoryId);
        Assert.Null(captured.AccountId);
        Assert.Equal(TransactionOrderField.Date, captured.OrderBy);
        Assert.False(captured.Asc);
    }

    [Theory]
    [InlineData("type=invalid")]
    [InlineData("orderBy=invalid")]
    [InlineData("categoryId=not-a-guid")]
    [InlineData("accountId=not-a-guid")]
    [InlineData("orderBy=99")]
    [InlineData("page=0")]
    [InlineData("pageSize=101")]
    [InlineData("page=abc")]
    public async Task List_InvalidQueryParameter_Returns400WithoutCallingUseCase(string query)
    {
        var called = false;
        using var host = await CreateHostAsync(list: _ =>
        {
            called = true;
            return Paged();
        });
        var client = host.GetTestClient();

        var response = await client.GetAsync($"/api/transactions?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.False(called);
    }

    [Fact]
    public async Task List_ReturnsTheItemsAndTheTotalTheUseCaseGives()
    {
        using var host = await CreateHostAsync(list: _ => new ListTransactionsOutput([new ListTransactionsItemOutput(MakeTransaction(description: "A"))], 31));
        var client = host.GetTestClient();

        var response = await client.GetAsync("/api/transactions?page=4&pageSize=10");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var page = await ReadPageAsync(response);
        Assert.Equal(["A"], page.Items.Select(t => t.Description));
        Assert.Equal(31, page.Total);
    }

    [Theory]
    [InlineData("page=3&pageSize=25")]
    [InlineData("Page=3&PageSize=25")]
    public async Task List_WithPageParameters_PassesThePageToUseCase(string query)
    {
        ListTransactionsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        await client.GetAsync($"/api/transactions?{query}");

        Assert.Equal((3, 25), (captured!.Page, captured.PageSize));
    }

    [Fact]
    public async Task List_WithoutPageParameters_PassesTheFirstPageWithTheDefaultSize()
    {
        ListTransactionsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        await client.GetAsync("/api/transactions");

        Assert.Equal((1, 10), (captured!.Page, captured.PageSize));
    }

    private const string RequiredDescriptionMessage = "A descrição da transação é obrigatória.";

    /// <summary>The description property of a body in each way of having none: absent, null, empty and only spaces.</summary>
    private static readonly string[] MissingDescriptions = ["", "\"description\":null,", "\"description\":\"\",", "\"description\":\"   \","];

    public static TheoryData<string> WithoutDescription => new(MissingDescriptions);

    /// <summary>Stands for the repositories and the unit of work of the real use cases: every reference exists, and it records what is written.</summary>
    public class Store : DispatchProxy
    {
        public Transaction? Saved { get; set; }
        public List<string> Writes { get; } = [];

        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
        {
            switch (targetMethod!.Name)
            {
                case "ExistsAsync":
                    return Task.FromResult(true);
                case "GetExistingIdsAsync":
                    return Task.FromResult<IReadOnlySet<Guid>>(((IReadOnlyCollection<Guid>)args![0]!).ToHashSet());
                case "GetByIdAsync":
                    return Task.FromResult(Saved);
                case "AddAsync" or "SaveChangesAsync":
                    Writes.Add(targetMethod.Name);
                    return Task.CompletedTask;
                default:
                    throw new InvalidOperationException($"{targetMethod.Name} is not expected.");
            }
        }
    }

    /// <summary>The real use cases, as the API composes them, over the store.</summary>
    private static async Task<(IHost Host, Store Store)> CreateRealHostAsync()
    {
        var transactions = DispatchProxy.Create<ITransactionRepository, Store>();
        var store = (Store)transactions;

        var host = await new HostBuilder()
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    services.AddApplication();
                    services.AddSingleton(transactions);
                    services.AddSingleton(DispatchProxy.Create<ICategoryRepository, Store>());
                    services.AddSingleton(DispatchProxy.Create<IAccountRepository, Store>());
                    var unitOfWork = DispatchProxy.Create<IUnitOfWork, Store>();
                    services.AddSingleton(unitOfWork);
                    services.AddSingleton((Store)unitOfWork);
                    services.AddExceptionHandler<GlobalExceptionHandler>();
                    services.AddProblemDetails();
                    services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries()).AddApplicationPart(typeof(TransactionsController).Assembly);
                });
                webHost.Configure(app =>
                {
                    app.UseExceptionHandler();
                    app.UseRouting();
                    app.UseEndpoints(endpoints => endpoints.MapControllers());
                });
            })
            .StartAsync();

        return (host, store);
    }

    private static string Body(string description) =>
        $$"""{{{description}}"date":"2026-09-15","value":-12.50,"categoryId":"{{Guid.NewGuid()}}","accountId":"{{Guid.NewGuid()}}"}""";

    [Theory]
    [MemberData(nameof(WithoutDescription))]
    public async Task Create_WithoutDescription_Returns400AndWritesNothing(string description)
    {
        var (host, store) = await CreateRealHostAsync();
        using var _ = host;

        var response = await host.GetTestClient().PostAsync("/api/transactions", Json(Body(description)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(RequiredDescriptionMessage, (await ReadProblemDetailsAsync(response)).Detail);
        Assert.Empty(store.Writes);
        Assert.Empty(host.Services.GetRequiredService<Store>().Writes);
    }

    [Theory]
    [MemberData(nameof(WithoutDescription))]
    public async Task Update_WithoutDescription_Returns400AndKeepsTheTransaction(string description)
    {
        var (host, store) = await CreateRealHostAsync();
        using var _ = host;
        store.Saved = MakeTransaction();

        var response = await host.GetTestClient().PutAsync($"/api/transactions/{store.Saved.Id}", Json(Body(description)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(RequiredDescriptionMessage, (await ReadProblemDetailsAsync(response)).Detail);
        Assert.Equal("Mercado", store.Saved.Description.Value);
        Assert.Equal(150.75m, store.Saved.Value.Amount);
        Assert.Empty(host.Services.GetRequiredService<Store>().Writes);
    }

    [Fact]
    public async Task CreateBatch_ItemsWithoutDescription_Returns400PointingEachOneAndWritesNothing()
    {
        var (host, store) = await CreateRealHostAsync();
        using var _ = host;
        var items = MissingDescriptions.Select(Body).Prepend(Body("\"description\":\"Padaria\","));

        var response = await host.GetTestClient().PostAsync("/api/transactions/batch", Json($$"""{"items":[{{string.Join(",", items)}}]}"""));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var errors = (await ReadValidationProblemAsync(response)).Errors;
        Assert.Equal(["items[1]", "items[2]", "items[3]", "items[4]"], errors.Keys.Order());
        Assert.All(errors.Values, messages => Assert.Equal([RequiredDescriptionMessage], messages));
        Assert.Empty(store.Writes);
        Assert.Empty(host.Services.GetRequiredService<Store>().Writes);
    }

    private sealed record PageBody(List<TransactionResponseBody> Items, int Total);

    private sealed record TransactionResponseBody(Guid Id, string? Description, DateTime Date, decimal Value, Guid CategoryId, Guid AccountId);

    private static readonly object BatchItem = new { description = "Padaria", date = ValidDate, value = -12.50m, categoryId = Guid.NewGuid(), accountId = Guid.NewGuid() };

    private static async Task<HttpValidationProblemDetails> ReadValidationProblemAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<HttpValidationProblemDetails>(body)!;
    }

    [Fact]
    public async Task CreateBatch_ValidBody_PassesTheItemsInOrderAndReturns201WithTheCount()
    {
        CreateTransactionBatchInput? received = null;
        var categoryId = Guid.NewGuid();
        var accountId = Guid.NewGuid();
        using var host = await CreateHostAsync(createBatch: input =>
        {
            received = input;
            return new CreateTransactionBatchOutput(input.Items!.Count);
        });
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch", new
        {
            items = new object?[]
            {
                new { description = "Padaria", date = ValidDate, value = -12.50m, categoryId, accountId },
                null,
                new { date = ValidDate, value = 1500m, categoryId, accountId }
            }
        });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Null(response.Headers.Location);
        Assert.Equal("""{"created":3}""", await response.Content.ReadAsStringAsync());
        Assert.Equal(3, received!.Items!.Count);
        Assert.Equal(new CreateTransactionInput("Padaria", ValidDate, -12.50m, categoryId, accountId), received.Items[0]);
        Assert.Null(received.Items[1]);
        Assert.Equal(new CreateTransactionInput(null, ValidDate, 1500m, categoryId, accountId), received.Items[2]);
    }

    [Fact]
    public async Task CreateBatch_InvalidItems_Returns400WithTheErrorsByItemWithoutTheirData()
    {
        using var host = await CreateHostAsync(createBatch: _ => throw new BatchValidationException(new Dictionary<string, string[]>
        {
            ["items[0]"] = ["O valor da transação não pode ser zero.", "Categoria não encontrada."]
        }));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch", new
        {
            items = new[] { new { description = "SEGREDO-123", date = ValidDate, value = 0m, categoryId = Guid.NewGuid(), accountId = Guid.NewGuid() } }
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("SEGREDO-123", body);
        var problem = await ReadValidationProblemAsync(response);
        Assert.Equal("O lote tem itens inválidos.", problem.Detail);
        Assert.Equal(["O valor da transação não pode ser zero.", "Categoria não encontrada."], problem.Errors["items[0]"]);
    }

    [Fact]
    public async Task CreateBatch_EmptyOrOverTheLimit_Returns400()
    {
        using var host = await CreateHostAsync(createBatch: _ => throw new AppException("O lote deve ter de 1 a 2.000 transações."));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch", new { items = Array.Empty<object>() });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O lote deve ter de 1 a 2.000 transações.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task CreateBatch_FieldOfTheWrongType_Returns400FromTheValidationWithoutTheItemData()
    {
        using var host = await CreateHostAsync(createBatch: _ => throw new InvalidOperationException("The use case must not run."));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch", new
        {
            items = new object[] { BatchItem, new { description = "SEGREDO-123", date = ValidDate, value = "muito-dinheiro", categoryId = Guid.NewGuid(), accountId = Guid.NewGuid() } }
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("SEGREDO-123", body);
        Assert.DoesNotContain("muito-dinheiro", body);
        var problem = await ReadValidationProblemAsync(response);
        Assert.Contains(problem.Errors.Keys, key => key.Contains("items[1].value", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task CreateBatch_UnexpectedError_Returns500WithTheGenericDetail()
    {
        using var host = await CreateHostAsync(createBatch: _ => throw new InvalidOperationException("stack trace secret"));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch", new { items = new[] { BatchItem } });

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("stack trace secret", body);
        Assert.Equal("Ocorreu um erro inesperado.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task CheckBatch_ValidBody_PassesTheItemsAndReturns200WithTheDuplicates()
    {
        CheckTransactionBatchInput? received = null;
        var accountId = Guid.NewGuid();
        var registeredId = Guid.NewGuid();
        using var host = await CreateHostAsync(checkBatch: input =>
        {
            received = input;
            return new CheckTransactionBatchOutput([new TransactionBatchDuplicateOutput(0, registeredId, "Farmácia"), new TransactionBatchDuplicateOutput(2, registeredId, "Cinema")]);
        });
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch/duplicates", new
        {
            items = new object?[] { new { accountId, date = ValidDate, value = -42.90m }, new { accountId, date = ValidDate }, null }
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var duplicates = json.RootElement.GetProperty("duplicates").EnumerateArray()
            .Select(d => (d.GetProperty("index").GetInt32(), d.GetProperty("transactionId").GetGuid(), d.GetProperty("description").GetString()))
            .ToList();
        Assert.Equal([(0, registeredId, "Farmácia"), (2, registeredId, "Cinema")], duplicates);
        Assert.Equal(
            new CheckTransactionBatchItemInput?[] { new(accountId, ValidDate, -42.90m), new(accountId, ValidDate, null), null },
            received!.Items!);
    }

    [Fact]
    public async Task CheckBatch_InvalidItems_Returns400WithTheErrorsByItem()
    {
        using var host = await CreateHostAsync(checkBatch: _ => throw new BatchValidationException(new Dictionary<string, string[]>
        {
            ["items[0]"] = ["O valor da transação é obrigatório."]
        }));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch/duplicates", new { items = new[] { new { accountId = Guid.NewGuid(), date = ValidDate } } });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(["O valor da transação é obrigatório."], (await ReadValidationProblemAsync(response)).Errors["items[0]"]);
    }

    private static StringContent Json(string body) => new(body, System.Text.Encoding.UTF8, "application/json");

    [Fact]
    public async Task DeleteBatch_ValidBody_PassesTheIdsAsTextAndReturns200WithTheCount()
    {
        DeleteTransactionBatchInput? received = null;
        var id = Guid.NewGuid();
        using var host = await CreateHostAsync(deleteBatch: input =>
        {
            received = input;
            return new DeleteTransactionBatchOutput(2);
        });
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch/delete", new { ids = new object?[] { id, "abc", null, id } });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("""{"deleted":2}""", await response.Content.ReadAsStringAsync());
        Assert.Equal([id.ToString(), "abc", null, id.ToString()], received!.Ids!);
    }

    [Fact]
    public async Task DeleteBatch_NothingDeleted_Returns200WithZero()
    {
        using var host = await CreateHostAsync(deleteBatch: _ => new DeleteTransactionBatchOutput(0));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch/delete", new { ids = new[] { Guid.NewGuid() } });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("""{"deleted":0}""", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task DeleteBatch_InvalidIds_Returns400WithTheErrorsByIdWithoutTheirText()
    {
        using var host = await CreateHostAsync(deleteBatch: _ => throw new BatchValidationException(new Dictionary<string, string[]>
        {
            ["ids[1]"] = ["O identificador é inválido."],
            ["ids[2]"] = ["O identificador é obrigatório."]
        }));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch/delete", new { ids = new object?[] { Guid.NewGuid(), "SEGREDO-123", null } });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("SEGREDO-123", body);
        var problem = await ReadValidationProblemAsync(response);
        Assert.Equal("O lote tem itens inválidos.", problem.Detail);
        Assert.Equal(["O identificador é inválido."], problem.Errors["ids[1]"]);
        Assert.Equal(["O identificador é obrigatório."], problem.Errors["ids[2]"]);
    }

    [Fact]
    public async Task DeleteBatch_EmptyOrOverTheLimit_Returns400()
    {
        using var host = await CreateHostAsync(deleteBatch: _ => throw new AppException("O lote deve ter de 1 a 2.000 identificadores."));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch/delete", new { ids = Array.Empty<string>() });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O lote deve ter de 1 a 2.000 identificadores.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task DeleteBatch_BodyWithoutIds_PassesANullListToTheUseCase()
    {
        DeleteTransactionBatchInput? received = null;
        using var host = await CreateHostAsync(deleteBatch: input =>
        {
            received = input;
            throw new AppException("O lote deve ter de 1 a 2.000 identificadores.");
        });
        var client = host.GetTestClient();

        var response = await client.PostAsync("/api/transactions/batch/delete", Json("{}"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Null(received!.Ids);
        Assert.Equal("O lote deve ter de 1 a 2.000 identificadores.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Theory]
    [InlineData("")]
    [InlineData("null")]
    [InlineData("{\"ids\": [123]}")]
    [InlineData("{\"ids\": [{\"id\": \"SEGREDO-123\"}]}")]
    [InlineData("{\"ids\": [\"SEGREDO-123\"")]
    public async Task DeleteBatch_AbsentNullWrongTypeOrMalformedBody_Returns400FromTheValidationWithoutRunningTheUseCase(string body)
    {
        using var host = await CreateHostAsync(deleteBatch: _ => throw new InvalidOperationException("The use case must not run."));
        var client = host.GetTestClient();

        var response = await client.PostAsync("/api/transactions/batch/delete", Json(body));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.DoesNotContain("SEGREDO-123", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task DeleteBatch_UnexpectedError_Returns500WithTheGenericDetail()
    {
        using var host = await CreateHostAsync(deleteBatch: _ => throw new InvalidOperationException("stack trace secret"));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/transactions/batch/delete", new { ids = new[] { Guid.NewGuid() } });

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("stack trace secret", body);
        Assert.Equal("Ocorreu um erro inesperado.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task DeleteBatch_DoesNotChangeTheOtherRoutes()
    {
        var deleted = new List<Guid>();
        using var host = await CreateHostAsync(
            delete: input => deleted.Add(input.Id),
            createBatch: input => new CreateTransactionBatchOutput(input.Items!.Count),
            checkBatch: _ => new CheckTransactionBatchOutput([]),
            deleteBatch: _ => throw new InvalidOperationException("Only the new route may reach it."));
        var client = host.GetTestClient();
        var id = Guid.NewGuid();

        var single = await client.DeleteAsync($"/api/transactions/{id}");
        var created = await client.PostAsJsonAsync("/api/transactions/batch", new { items = new[] { BatchItem } });
        var checkedBatch = await client.PostAsJsonAsync("/api/transactions/batch/duplicates", new { items = new object[] { new { accountId = Guid.NewGuid(), date = ValidDate, value = 1m } } });

        Assert.Equal(HttpStatusCode.NoContent, single.StatusCode);
        Assert.Equal([id], deleted);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.Equal(HttpStatusCode.OK, checkedBatch.StatusCode);
    }

    [Theory]
    [InlineData("api/transactions/batch")]
    [InlineData("api/transactions/batch/duplicates")]
    [InlineData("api/transactions/batch/delete")]
    public async Task BatchEndpoints_LimitTheRequestBodyTo4MB(string route)
    {
        using var host = await CreateHostAsync();

        var endpoint = host.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .Single(e => e.RoutePattern.RawText == route);

        Assert.Equal(4L * 1024 * 1024, endpoint.Metadata.GetMetadata<IRequestSizeLimitMetadata>()?.MaxRequestBodySize);
    }

    private sealed class FakeCreateTransactionUseCase(Func<CreateTransactionInput, CreateTransactionOutput> handler) : ICreateTransactionUseCase
    {
        public Task<CreateTransactionOutput> Execute(CreateTransactionInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeUpdateTransactionUseCase(Func<UpdateTransactionInput, UpdateTransactionOutput> handler) : IUpdateTransactionUseCase
    {
        public Task<UpdateTransactionOutput> Execute(UpdateTransactionInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeDeleteTransactionUseCase(Action<DeleteTransactionInput> handler) : IDeleteTransactionUseCase
    {
        public Task Execute(DeleteTransactionInput input)
        {
            handler(input);
            return Task.CompletedTask;
        }
    }

    private sealed class FakeListTransactionsUseCase(Func<ListTransactionsInput, ListTransactionsOutput> handler) : IListTransactionsUseCase
    {
        public Task<ListTransactionsOutput> Execute(ListTransactionsInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeCreateTransactionBatchUseCase(Func<CreateTransactionBatchInput, CreateTransactionBatchOutput> handler) : ICreateTransactionBatchUseCase
    {
        public Task<CreateTransactionBatchOutput> Execute(CreateTransactionBatchInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeCheckTransactionBatchUseCase(Func<CheckTransactionBatchInput, CheckTransactionBatchOutput> handler) : ICheckTransactionBatchUseCase
    {
        public Task<CheckTransactionBatchOutput> Execute(CheckTransactionBatchInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeDeleteTransactionBatchUseCase(Func<DeleteTransactionBatchInput, DeleteTransactionBatchOutput> handler) : IDeleteTransactionBatchUseCase
    {
        public Task<DeleteTransactionBatchOutput> Execute(DeleteTransactionBatchInput input) => Task.FromResult(handler(input));
    }
}
