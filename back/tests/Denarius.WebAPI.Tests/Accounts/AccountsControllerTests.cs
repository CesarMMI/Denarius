using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Denarius.Application.Exceptions;
using Denarius.Application.IO;
using Denarius.Application.IO.Accounts;
using Denarius.Application.UseCases.Accounts.Create;
using Denarius.Application.UseCases.Accounts.Delete;
using Denarius.Application.UseCases.Accounts.List;
using Denarius.Application.UseCases.Accounts.Update;
using Denarius.Domain.Entities;
using Denarius.Domain.Exceptions;
using Denarius.Domain.ValueObjects;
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

    private static AccountOutput MakeOutput(string name = "Carteira", string color = "#FF0000", decimal balance = 0m, decimal monthBalance = 0m, decimal currentBalance = 0m, bool canDelete = true) =>
        new(new Account(name, new Color(color)), balance, monthBalance, currentBalance, canDelete);

    private static async Task<IHost> CreateHostAsync(
        Func<CreateAccountInput, AccountOutput>? create = null,
        Func<(Guid Id, UpdateAccountInput Input), AccountOutput>? update = null,
        Action<Guid>? delete = null,
        Func<ListAccountsInput, PagedOutput<AccountOutput>>? list = null)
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
                    services.AddExceptionHandler<GlobalExceptionHandler>();
                    services.AddProblemDetails();
                    services.AddControllers(options => options.UseCamelCaseRoutes()).AddApplicationPart(typeof(AccountsController).Assembly);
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

    private static PagedOutput<AccountOutput> Paged(params AccountOutput[] items) => new(items, items.Length);

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<T>(body, JsonOptions)!;
    }

    private static async Task<ProblemDetails> ReadProblemDetailsAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<ProblemDetails>(body)!;
    }

    [Fact]
    public async Task Create_ValidInput_Returns201WithLocationHeaderAndBody()
    {
        var output = MakeOutput();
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
        Assert.Equal(0m, body.Balance);
        Assert.Equal(0m, body.MonthBalance);
        Assert.Equal(0m, body.CurrentBalance);
        Assert.True(body.CanDelete);
    }

    [Fact]
    public async Task Create_WithABalanceInTheBody_IgnoresIt()
    {
        using var host = await CreateHostAsync(create: _ => MakeOutput());
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/accounts", new { name = "Carteira", color = "#FF0000", balance = 1000m, currentBalance = 1000m });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(0m, (await ReadAsync<AccountResponseBody>(response)).Balance);
    }

    [Fact]
    public async Task Create_UseCaseThrowsDomainException_Returns400()
    {
        using var host = await CreateHostAsync(create: _ => throw new DomainException("O nome da conta não pode ser vazio."));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/accounts", new { name = "", color = "#FF0000" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("O nome da conta não pode ser vazio.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task Update_ValidInput_Returns200WithUpdatedBody()
    {
        var id = Guid.NewGuid();
        (Guid Id, UpdateAccountInput Input)? received = null;
        using var host = await CreateHostAsync(update: request =>
        {
            received = request;
            return MakeOutput(name: "Banco", color: "#00FF00");
        });
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/accounts/{id}", new { name = "Banco", color = "#0F0" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(id, received!.Value.Id);
        Assert.Equal("Banco", received.Value.Input.Name);
        Assert.Equal("#0F0", received.Value.Input.Color);
        var body = await ReadAsync<AccountResponseBody>(response);
        Assert.Equal("Banco", body.Name);
        Assert.Equal("#00FF00", body.Color);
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
        using var host = await CreateHostAsync(delete: deletedIdArg => deletedId = deletedIdArg);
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

    [Fact]
    public async Task List_Returns200WithTheBalancesOfEachAccount()
    {
        var output = MakeOutput(name: "Banco", balance: 100m, monthBalance: -20m, currentBalance: 120m, canDelete: false);
        using var host = await CreateHostAsync(list: _ => Paged(output, MakeOutput(name: "Carteira")));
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
        Assert.Equal(new DateTime(2026, 9, 1), captured.DateRef!.Value.Date);
        Assert.True(captured.WithTransaction);
        Assert.Equal(AccountBalanceSign.Negative, captured.BalanceSign);
        Assert.Equal(AccountOrderField.CurrentBalance, captured.OrderBy);
        Assert.False(captured.Ascending);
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
        Assert.True(captured.Ascending);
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
    public async Task List_ReturnsTheItemsAndTheTotalTheUseCaseGives()
    {
        using var host = await CreateHostAsync(list: _ => new PagedOutput<AccountOutput>([MakeOutput(name: "Banco")], 13));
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

        Assert.Equal(new PageInput(number, size), captured!.Page);
    }

    private sealed record PageBody(List<AccountResponseBody> Items, int Total);

    private sealed record AccountResponseBody(Guid Id, string Name, string Color, decimal Balance, decimal MonthBalance, decimal CurrentBalance, bool CanDelete);

    private sealed class FakeCreateAccountUseCase(Func<CreateAccountInput, AccountOutput> handler) : ICreateAccountUseCase
    {
        public Task<AccountOutput> Execute(CreateAccountInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeUpdateAccountUseCase(Func<(Guid Id, UpdateAccountInput Input), AccountOutput> handler) : IUpdateAccountUseCase
    {
        public Task<AccountOutput> Execute((Guid Id, UpdateAccountInput Input) input) => Task.FromResult(handler(input));
    }

    private sealed class FakeDeleteAccountUseCase(Action<Guid> handler) : IDeleteAccountUseCase
    {
        public Task Execute(Guid input)
        {
            handler(input);
            return Task.CompletedTask;
        }
    }

    private sealed class FakeListAccountsUseCase(Func<ListAccountsInput, PagedOutput<AccountOutput>> handler) : IListAccountsUseCase
    {
        public Task<PagedOutput<AccountOutput>> Execute(ListAccountsInput input) => Task.FromResult(handler(input));
    }
}
