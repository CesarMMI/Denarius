using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Denarius.Application.Accounts.Create;
using Denarius.Application.Accounts.Delete;
using Denarius.Application.Accounts.List;
using Denarius.Application.Accounts.Update;
using Denarius.Application.Shared;
using Denarius.Domain.Accounts;
using Denarius.Domain.Shared;
using Denarius.WebAPI.Binding;
using Denarius.WebAPI.Controllers;
using Denarius.WebAPI.Middleware;
using Denarius.WebAPI.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Denarius.WebAPI.Tests.Accounts;

public class AccountsControllerTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private static Account MakeAccount(string name = "Carteira", string color = "#FF0000") => new(new Name(name), new Color(color));

    private static ListAccountsItemOutput MakeItem(string name = "Carteira", string color = "#FF0000", decimal balance = 0m, decimal monthBalance = 0m, decimal currentBalance = 0m, bool canDelete = true) =>
        new(MakeAccount(name, color), balance, monthBalance, currentBalance, canDelete);

    private static async Task<IHost> CreateHostAsync(
        Func<CreateAccountInput, CreateAccountOutput>? create = null,
        Func<UpdateAccountInput, UpdateAccountOutput>? update = null,
        Action<DeleteAccountInput>? delete = null,
        Func<ListAccountsInput, ListAccountsOutput>? list = null)
    {
        var host = await new HostBuilder()
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    services.AddSingleton<ICreateAccountUseCase>(new FakeCreateAccountUseCase(
                        create ?? (_ => throw new InvalidOperationException("Create not configured for this test."))));
                    services.AddSingleton<IUpdateAccountUseCase>(new FakeUpdateAccountUseCase(
                        update ?? (_ => throw new InvalidOperationException("Update not configured for this test."))));
                    services.AddSingleton<IDeleteAccountUseCase>(new FakeDeleteAccountUseCase(
                        delete ?? (_ => throw new InvalidOperationException("Delete not configured for this test."))));
                    services.AddSingleton<IListAccountsUseCase>(new FakeListAccountsUseCase(
                        list ?? (_ => throw new InvalidOperationException("List not configured for this test."))));
                    services.AddErrorHandling();
                    services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries()).UseInvalidRequestAnswers().AddApplicationPart(typeof(AccountsController).Assembly);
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

    private static ListAccountsOutput Paged(params ListAccountsItemOutput[] items) => new(items, items.Length);

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<T>(body, JsonOptions)!;
    }

    private static async Task<IEnumerable<string>> ReadKeysAsync(HttpResponseMessage response) =>
        JsonNode.Parse(await response.Content.ReadAsStringAsync())!.AsObject().Select(property => property.Key);

    private static async Task<ProblemDetails> ReadProblemDetailsAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<ProblemDetails>(body)!;
    }

    [Fact]
    public async Task Create_ValidInput_Returns201WithLocationHeaderAndBody()
    {
        var output = new CreateAccountOutput(MakeAccount());
        CreateAccountInput? received = null;
        using var host = await CreateHostAsync(create: input =>
        {
            received = input;
            return output;
        });
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/accounts", new { name = "Carteira", color = "#FF0000" });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal($"/api/accounts/{output.Id}", response.Headers.Location?.ToString());
        Assert.Equal("Carteira", received!.Name);
        Assert.Equal("#FF0000", received.Color);
        var body = await ReadAsync<AccountResponseBody>(response);
        Assert.Equal(output.Id, body.Id);
        Assert.Equal(["id", "createdAt", "updatedAt", "name", "color"], await ReadKeysAsync(response));
    }

    [Fact]
    public async Task Create_WithABalanceInTheBody_IgnoresIt()
    {
        using var host = await CreateHostAsync(create: _ => new CreateAccountOutput(MakeAccount()));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/accounts", new { name = "Carteira", color = "#FF0000", balance = 1000m, currentBalance = 1000m });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(["id", "createdAt", "updatedAt", "name", "color"], await ReadKeysAsync(response));
    }

    [Fact]
    public async Task Create_UseCaseThrowsDomainException_Returns400()
    {
        using var host = await CreateHostAsync(create: _ => throw new DomainException("O nome não pode ser vazio."));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/accounts", new { name = "", color = "#FF0000" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O nome não pode ser vazio.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task Update_ValidInput_Returns200WithUpdatedBody()
    {
        var id = Guid.NewGuid();
        UpdateAccountInput? received = null;
        using var host = await CreateHostAsync(update: request =>
        {
            received = request;
            return new UpdateAccountOutput(MakeAccount(name: "Banco", color: "#00FF00"));
        });
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/accounts/{id}", new { name = "Banco", color = "#0F0" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(id, received!.Id);
        Assert.Equal("Banco", received.Name);
        Assert.Equal("#0F0", received.Color);
        var body = await ReadAsync<AccountResponseBody>(response);
        Assert.Equal("Banco", body.Name);
        Assert.Equal("#00FF00", body.Color);
        Assert.Equal(["id", "createdAt", "updatedAt", "name", "color"], await ReadKeysAsync(response));
    }

    [Fact]
    public async Task Update_WithAnotherIdInTheBody_UsesTheOneOfTheRoute()
    {
        var id = Guid.NewGuid();
        UpdateAccountInput? received = null;
        using var host = await CreateHostAsync(update: input =>
        {
            received = input;
            return new UpdateAccountOutput(MakeAccount());
        });
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/accounts/{id}", new { id = Guid.NewGuid(), name = "Banco", color = "#0F0" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(id, received!.Id);
    }

    [Fact]
    public async Task Update_UnknownAccount_Returns404()
    {
        using var host = await CreateHostAsync(update: _ => throw new NotFoundException("Conta não encontrada."));
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/accounts/{Guid.NewGuid()}", new { name = "X", color = "#FFFFFF" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("Conta não encontrada.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task Delete_ExistingAccount_Returns204()
    {
        var id = Guid.NewGuid();
        Guid? deletedId = null;
        using var host = await CreateHostAsync(delete: input => deletedId = input.Id);
        var client = host.GetTestClient();

        var response = await client.DeleteAsync($"/api/accounts/{id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(id, deletedId);
    }

    [Fact]
    public async Task Delete_AccountHasTransactions_Returns400()
    {
        using var host = await CreateHostAsync(delete: _ =>
            throw new DomainException("Não é possível excluir uma conta que possui transações associadas."));
        var client = host.GetTestClient();

        var response = await client.DeleteAsync($"/api/accounts/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Não é possível excluir uma conta que possui transações associadas.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task Delete_UnknownAccount_Returns404()
    {
        using var host = await CreateHostAsync(delete: _ => throw new NotFoundException("Conta não encontrada."));
        var client = host.GetTestClient();

        var response = await client.DeleteAsync($"/api/accounts/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    /// <summary>The handler declines to answer this client. MVC answers in its place: without it, the framework turns a 404 into a 500.</summary>
    [Fact]
    public async Task Delete_UnknownAccountForAClientThatDoesNotAcceptJson_StillReturns404()
    {
        using var host = await CreateHostAsync(delete: _ => throw new NotFoundException("Conta não encontrada."));
        using var request = new HttpRequestMessage(HttpMethod.Delete, $"/api/accounts/{Guid.NewGuid()}");
        request.Headers.Accept.ParseAdd("text/html");

        var response = await host.GetTestClient().SendAsync(request);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    private const string AccountId = "11111111-1111-1111-1111-111111111111";
    private const string DestinationId = "22222222-2222-2222-2222-222222222222";

    [Theory]
    [InlineData("", false, null)]
    [InlineData("?deleteTransactions=true", true, null)]
    [InlineData("?deleteTransactions=True", true, null)]
    [InlineData("?deleteTransactions=false", false, null)]
    [InlineData("?DeleteTransactions=true", true, null)]
    [InlineData($"?moveTransactionsTo={DestinationId}", false, DestinationId)]
    [InlineData($"?movetransactionsto={DestinationId}", false, DestinationId)]
    [InlineData($"?moveTransactionsTo={AccountId}", false, AccountId)]
    [InlineData("?moveTransactionsTo=00000000-0000-0000-0000-000000000000", false, "00000000-0000-0000-0000-000000000000")]
    [InlineData($"?deleteTransactions=true&moveTransactionsTo={DestinationId}", true, DestinationId)]
    public async Task Delete_PassesTheChoiceToUseCase(string query, bool deleteTransactions, string? destination)
    {
        DeleteAccountInput? received = null;
        using var host = await CreateHostAsync(delete: input => received = input);

        var response = await host.GetTestClient().DeleteAsync($"/api/accounts/{AccountId}{query}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(new DeleteAccountInput(Guid.Parse(AccountId), deleteTransactions, destination is null ? null : Guid.Parse(destination)), received);
    }

    [Theory]
    [InlineData("deleteTransactions=true&deleteTransactions=true", "deleteTransactions")]
    [InlineData("deleteTransactions=false&deleteTransactions=true", "deleteTransactions")]
    [InlineData("deleteTransactions=true&DeleteTransactions=true", "deleteTransactions")]
    [InlineData("deleteTransactions=", "deleteTransactions")]
    [InlineData("deleteTransactions", "deleteTransactions")]
    [InlineData("deleteTransactions=%20", "deleteTransactions")]
    [InlineData($"moveTransactionsTo={DestinationId}&moveTransactionsTo={DestinationId}", "moveTransactionsTo")]
    [InlineData($"moveTransactionsTo={DestinationId}&moveTransactionsTo={AccountId}", "moveTransactionsTo")]
    [InlineData($"moveTransactionsTo={DestinationId}&MoveTransactionsTo={DestinationId}", "moveTransactionsTo")]
    [InlineData("moveTransactionsTo=", "moveTransactionsTo")]
    [InlineData("moveTransactionsTo", "moveTransactionsTo")]
    [InlineData("moveTransactionsTo=%20", "moveTransactionsTo")]
    public async Task Delete_RepeatedOrEmptyChoice_Returns400WithoutCallingUseCase(string query, string key)
    {
        var called = false;
        using var host = await CreateHostAsync(delete: _ => called = true);

        var response = await host.GetTestClient().DeleteAsync($"/api/accounts/{AccountId}?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.False(called);
        var problem = JsonSerializer.Deserialize<ValidationProblemDetails>(await response.Content.ReadAsStringAsync())!;
        Assert.Equal([key], problem.Errors.Keys);
        Assert.Equal([$"Informe um só valor em {key}."], problem.Errors[key]);
    }

    [Theory]
    [InlineData("deleteTransactions=1", "deleteTransactions")]
    [InlineData("deleteTransactions=yes", "deleteTransactions")]
    [InlineData("moveTransactionsTo=abc", "moveTransactionsTo")]
    [InlineData("moveTransactionsTo=123", "moveTransactionsTo")]
    public async Task Delete_UnreadableChoice_Returns400WithoutCallingUseCase(string query, string key)
    {
        var called = false;
        using var host = await CreateHostAsync(delete: _ => called = true);

        var response = await host.GetTestClient().DeleteAsync($"/api/accounts/{AccountId}?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.False(called);
        var problem = JsonSerializer.Deserialize<ValidationProblemDetails>(await response.Content.ReadAsStringAsync())!;
        Assert.Equal([key], problem.Errors.Keys);
    }

    [Fact]
    public async Task Delete_UseCaseRefusesTheChoice_Returns400()
    {
        using var host = await CreateHostAsync(delete: _ => throw new AppException("Conta de destino não encontrada."));

        var response = await host.GetTestClient().DeleteAsync($"/api/accounts/{AccountId}?moveTransactionsTo={DestinationId}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Conta de destino não encontrada.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task List_Returns200WithTheBalancesOfEachAccount()
    {
        var output = MakeItem(name: "Banco", balance: 100m, monthBalance: -20m, currentBalance: 120m, canDelete: false);
        using var host = await CreateHostAsync(list: _ => Paged(output, MakeItem(name: "Carteira")));
        var client = host.GetTestClient();

        var response = await client.GetAsync("/api/accounts");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = (await ReadAsync<PageBody>(response)).Items;
        Assert.Equal(["Banco", "Carteira"], body.Select(a => a.Name));
        Assert.Equal(new AccountResponseBody(output.Id, "Banco", "#FF0000", 100m, -20m, 120m, false), body[0]);
    }

    [Fact]
    public async Task List_WithQueryParameters_BindsThemAndPassesToUseCase()
    {
        ListAccountsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        var response = await client.GetAsync(
            "/api/accounts?name=Ban&dateRef=2026-09-01&withTransaction=true&balanceSign=negative&orderBy=currentBalance&asc=false");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Ban", captured!.Name);
        Assert.Equal(new DateOnly(2026, 9, 1), captured.DateRef);
        Assert.True(captured.WithTransaction);
        Assert.Equal(AccountBalanceSign.Negative, captured.BalanceSign);
        Assert.Equal(AccountOrderField.CurrentBalance, captured.OrderBy);
        Assert.False(captured.Asc);
    }

    [Theory]
    [InlineData("balanceSign=all", AccountBalanceSign.All)]
    [InlineData("balanceSign=positive", AccountBalanceSign.Positive)]
    [InlineData("balanceSign=Zero", AccountBalanceSign.Zero)]
    public async Task List_BalanceSign_BindsIgnoringCase(string query, AccountBalanceSign expected)
    {
        ListAccountsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        await client.GetAsync($"/api/accounts?{query}");

        Assert.Equal(expected, captured!.BalanceSign);
    }

    [Theory]
    [InlineData("orderBy=balance", AccountOrderField.Balance)]
    [InlineData("orderBy=monthBalance", AccountOrderField.MonthBalance)]
    [InlineData("orderBy=name", AccountOrderField.Name)]
    public async Task List_OrderBy_BindsEachField(string query, AccountOrderField expected)
    {
        ListAccountsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        await client.GetAsync($"/api/accounts?{query}");

        Assert.Equal(expected, captured!.OrderBy);
    }

    [Fact]
    public async Task List_DefaultQueryParameters_OrdersByNameAscendingWithNoFilters()
    {
        ListAccountsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        await client.GetAsync("/api/accounts");

        Assert.Null(captured!.Name);
        Assert.Null(captured.DateRef);
        Assert.Null(captured.WithTransaction);
        Assert.Equal(AccountBalanceSign.All, captured.BalanceSign);
        Assert.Equal(AccountOrderField.Name, captured.OrderBy);
        Assert.True(captured.Asc);
    }

    [Theory]
    [InlineData("balanceSign=invalid")]
    [InlineData("orderBy=invalid")]
    [InlineData("withTransaction=maybe")]
    [InlineData("dateRef=not-a-date")]
    [InlineData("orderBy=99")]
    [InlineData("page=0")]
    [InlineData("pageSize=101")]
    [InlineData("pageSize=abc")]
    public async Task List_InvalidQueryParameter_Returns400WithoutCallingUseCase(string query)
    {
        var called = false;
        using var host = await CreateHostAsync(list: _ =>
        {
            called = true;
            return Paged();
        });
        var client = host.GetTestClient();

        var response = await client.GetAsync($"/api/accounts?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.False(called);
    }

    [Fact]
    public async Task List_ItemsBringTheBalancesAndWhetherTheAccountCanBeDeleted()
    {
        using var host = await CreateHostAsync(list: _ => Paged(MakeItem()));

        var response = await host.GetTestClient().GetAsync("/api/accounts");

        var item = JsonNode.Parse(await response.Content.ReadAsStringAsync())!["items"]![0]!.AsObject();
        Assert.Equal(["id", "createdAt", "updatedAt", "name", "color", "balance", "monthBalance", "currentBalance", "canDelete"], item.Select(property => property.Key));
    }

    [Theory]
    [InlineData("page=0", "page")]
    [InlineData("page=", "page")]
    [InlineData("page=abc", "page")]
    [InlineData("pageSize=101", "pageSize")]
    [InlineData("pageSize=abc", "pageSize")]
    [InlineData("orderBy=x", "orderBy")]
    [InlineData("asc=x", "asc")]
    public async Task List_InvalidQueryParameter_NamesItAsTheContract(string query, string key)
    {
        using var host = await CreateHostAsync();
        var client = host.GetTestClient();

        var response = await client.GetAsync($"/api/accounts?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = JsonSerializer.Deserialize<ValidationProblemDetails>(await response.Content.ReadAsStringAsync())!;
        Assert.Equal([key], problem.Errors.Keys);
        Assert.All(problem.Errors[key], message => Assert.DoesNotContain("Page", message, StringComparison.Ordinal));
    }

    [Fact]
    public async Task List_ReturnsTheItemsAndTheTotalTheUseCaseGives()
    {
        using var host = await CreateHostAsync(list: _ => new ListAccountsOutput([MakeItem(name: "Banco")], 13));
        var client = host.GetTestClient();

        var response = await client.GetAsync("/api/accounts?page=2&pageSize=10");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var page = await ReadAsync<PageBody>(response);
        Assert.Equal(["Banco"], page.Items.Select(a => a.Name));
        Assert.Equal(13, page.Total);
    }

    [Theory]
    [InlineData("", 1, 10)]
    [InlineData("?page=3&pageSize=25", 3, 25)]
    [InlineData("?Page=2&PageSize=25", 2, 25)]
    public async Task List_PassesThePageToUseCase(string query, int number, int size)
    {
        ListAccountsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        await client.GetAsync($"/api/accounts{query}");

        Assert.Equal((number, size), (captured!.Page, captured.PageSize));
    }

    private sealed record PageBody(List<AccountResponseBody> Items, int Total);

    private sealed record AccountResponseBody(Guid Id, string Name, string Color, decimal Balance, decimal MonthBalance, decimal CurrentBalance, bool CanDelete);

    private sealed class FakeCreateAccountUseCase(Func<CreateAccountInput, CreateAccountOutput> handler) : ICreateAccountUseCase
    {
        public Task<CreateAccountOutput> Execute(CreateAccountInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeUpdateAccountUseCase(Func<UpdateAccountInput, UpdateAccountOutput> handler) : IUpdateAccountUseCase
    {
        public Task<UpdateAccountOutput> Execute(UpdateAccountInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeDeleteAccountUseCase(Action<DeleteAccountInput> handler) : IDeleteAccountUseCase
    {
        public Task Execute(DeleteAccountInput input)
        {
            handler(input);
            return Task.CompletedTask;
        }
    }

    private sealed class FakeListAccountsUseCase(Func<ListAccountsInput, ListAccountsOutput> handler) : IListAccountsUseCase
    {
        public Task<ListAccountsOutput> Execute(ListAccountsInput input) => Task.FromResult(handler(input));
    }
}
