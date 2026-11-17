using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Denarius.Application.Exceptions;
using Denarius.Application.IO;
using Denarius.Application.IO.Transactions;
using Denarius.Application.UseCases.Transactions.Create;
using Denarius.Application.UseCases.Transactions.Delete;
using Denarius.Application.UseCases.Transactions.List;
using Denarius.Application.UseCases.Transactions.Update;
using Denarius.Domain.Entities;
using Denarius.Domain.Exceptions;
using Denarius.WebAPI.Controllers;
using Denarius.WebAPI.Middleware;
using Denarius.WebAPI.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Denarius.WebAPI.Tests.Transactions;

public class TransactionsControllerTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private static readonly DateTime ValidDate = new(2026, 9, 15, 0, 0, 0, DateTimeKind.Utc);

    private static TransactionOutput MakeOutput(string? description = "Mercado", decimal value = 150.75m, Guid? categoryId = null, Guid? accountId = null) =>
        new(new Transaction(description, ValidDate, value, categoryId ?? Guid.NewGuid(), accountId ?? Guid.NewGuid()));

    private static async Task<IHost> CreateHostAsync(
        Func<CreateTransactionInput, TransactionOutput>? create = null,
        Func<(Guid Id, UpdateTransactionInput Input), TransactionOutput>? update = null,
        Action<Guid>? delete = null,
        Func<ListTransactionsInput, PagedOutput<TransactionOutput>>? list = null)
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
                    services.AddExceptionHandler<GlobalExceptionHandler>();
                    services.AddProblemDetails();
                    services.AddControllers(options => options.UseCamelCaseRoutes()).AddApplicationPart(typeof(TransactionsController).Assembly);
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

    private static PagedOutput<TransactionOutput> Paged(params TransactionOutput[] items) => new(items, items.Length);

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
        var output = MakeOutput(categoryId: categoryId, accountId: accountId);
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
        var updated = MakeOutput(description: "Farmácia", value: 42.5m, categoryId: newCategoryId, accountId: newAccountId);
        (Guid Id, UpdateTransactionInput Input)? received = null;
        using var host = await CreateHostAsync(update: request =>
        {
            received = request;
            return updated;
        });
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/transactions/{id}", new { description = "Farmacia", date = ValidDate.AddDays(1), value = 42.5m, categoryId = newCategoryId, accountId = newAccountId });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(id, received!.Value.Id);
        Assert.Equal("Farmacia", received.Value.Input.Description);
        Assert.Equal(42.5m, received.Value.Input.Value);
        Assert.Equal(newCategoryId, received.Value.Input.CategoryId);
        Assert.Equal(newAccountId, received.Value.Input.AccountId);
        var body = await ReadTransactionAsync(response);
        Assert.Equal("Farmácia", body.Description);
        Assert.Equal(42.5m, body.Value);
        Assert.Equal(newAccountId, body.AccountId);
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
        using var host = await CreateHostAsync(delete: deletedIdArg => deletedId = deletedIdArg);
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
        var outputs = new[] { MakeOutput(description: "A"), MakeOutput(description: "B") };
        using var host = await CreateHostAsync(list: _ => Paged(outputs));
        var client = host.GetTestClient();

        var response = await client.GetAsync("/api/transactions");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadTransactionsAsync(response);
        Assert.Equal(2, body.Count);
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
        Assert.True(captured.Ascending);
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
        Assert.False(captured.Ascending);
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
        using var host = await CreateHostAsync(list: _ => new PagedOutput<TransactionOutput>([MakeOutput(description: "A")], 31));
        var client = host.GetTestClient();

        var response = await client.GetAsync("/api/transactions?page=4&pageSize=10");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var page = await ReadPageAsync(response);
        Assert.Equal(["A"], page.Items.Select(t => t.Description));
        Assert.Equal(31, page.Total);
    }

    [Fact]
    public async Task List_WithPageParameters_PassesThePageToUseCase()
    {
        ListTransactionsInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        await client.GetAsync("/api/transactions?page=3&pageSize=25");

        Assert.Equal(new PageInput(3, 25), captured!.Page);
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

        Assert.Equal(new PageInput(1, 10), captured!.Page);
    }

    private sealed record PageBody(List<TransactionResponseBody> Items, int Total);

    private sealed record TransactionResponseBody(Guid Id, string? Description, DateTime Date, decimal Value, Guid CategoryId, Guid AccountId);

    private sealed class FakeCreateTransactionUseCase(Func<CreateTransactionInput, TransactionOutput> handler) : ICreateTransactionUseCase
    {
        public Task<TransactionOutput> Execute(CreateTransactionInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeUpdateTransactionUseCase(Func<(Guid Id, UpdateTransactionInput Input), TransactionOutput> handler) : IUpdateTransactionUseCase
    {
        public Task<TransactionOutput> Execute((Guid Id, UpdateTransactionInput Input) input) => Task.FromResult(handler(input));
    }

    private sealed class FakeDeleteTransactionUseCase(Action<Guid> handler) : IDeleteTransactionUseCase
    {
        public Task Execute(Guid input)
        {
            handler(input);
            return Task.CompletedTask;
        }
    }

    private sealed class FakeListTransactionsUseCase(Func<ListTransactionsInput, PagedOutput<TransactionOutput>> handler) : IListTransactionsUseCase
    {
        public Task<PagedOutput<TransactionOutput>> Execute(ListTransactionsInput input) => Task.FromResult(handler(input));
    }
}
