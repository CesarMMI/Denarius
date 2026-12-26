using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Denarius.Application.Categories.Create;
using Denarius.Application.Categories.Delete;
using Denarius.Application.Categories.List;
using Denarius.Application.Categories.Update;
using Denarius.Application.Shared;
using Denarius.Domain.Categories;
using Denarius.Domain.Shared;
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

namespace Denarius.WebAPI.Tests.Categories;

public class CategoriesControllerTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private static Category MakeCategory(string name = "Lazer", string color = "#FF0000") => new(new Name(name), new Color(color));

    private static ListCategoriesItemOutput MakeItem(string name = "Lazer", string color = "#FF0000", int transactionCount = 0, decimal balance = 0m) =>
        new(MakeCategory(name, color), transactionCount, balance, canDelete: true);

    private static async Task<IHost> CreateHostAsync(
        Func<CreateCategoryInput, CreateCategoryOutput>? create = null,
        Func<UpdateCategoryInput, UpdateCategoryOutput>? update = null,
        Action<DeleteCategoryInput>? delete = null,
        Func<ListCategoriesInput, ListCategoriesOutput>? list = null)
    {
        var host = await new HostBuilder()
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    services.AddSingleton<ICreateCategoryUseCase>(new FakeCreateCategoryUseCase(
                        create ?? (_ => throw new InvalidOperationException("Create not configured for this test."))));
                    services.AddSingleton<IUpdateCategoryUseCase>(new FakeUpdateCategoryUseCase(
                        update ?? (_ => throw new InvalidOperationException("Update not configured for this test."))));
                    services.AddSingleton<IDeleteCategoryUseCase>(new FakeDeleteCategoryUseCase(
                        delete ?? (_ => throw new InvalidOperationException("Delete not configured for this test."))));
                    services.AddSingleton<IListCategoriesUseCase>(new FakeListCategoriesUseCase(
                        list ?? (_ => throw new InvalidOperationException("List not configured for this test."))));
                    services.AddExceptionHandler<GlobalExceptionHandler>();
                    services.AddProblemDetails();
                    services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries()).AddApplicationPart(typeof(CategoriesController).Assembly);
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

    private static async Task<CategoryResponseBody> ReadCategoryAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<CategoryResponseBody>(body, JsonOptions)!;
    }

    private static ListCategoriesOutput Paged(params ListCategoriesItemOutput[] items) => new(items, items.Length);

    private static async Task<PageBody> ReadPageAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<PageBody>(body, JsonOptions)!;
    }

    private static async Task<List<CategoryResponseBody>> ReadCategoriesAsync(HttpResponseMessage response) =>
        (await ReadPageAsync(response)).Items;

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
        var output = new CreateCategoryOutput(MakeCategory());
        CreateCategoryInput? received = null;
        using var host = await CreateHostAsync(create: input =>
        {
            received = input;
            return output;
        });
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/categories", new { name = "Lazer", color = "#FF0000" });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal($"/api/categories/{output.Id}", response.Headers.Location?.ToString());
        Assert.Equal("Lazer", received!.Name);
        Assert.Equal("#FF0000", received.Color);
        var body = await ReadCategoryAsync(response);
        Assert.Equal(output.Id, body.Id);
        Assert.Equal(["id", "createdAt", "updatedAt", "name", "color"], await ReadKeysAsync(response));
    }

    [Fact]
    public async Task Create_UseCaseThrowsDomainException_Returns400()
    {
        using var host = await CreateHostAsync(create: _ => throw new DomainException("O nome não pode ser vazio."));
        var client = host.GetTestClient();

        var response = await client.PostAsJsonAsync("/api/categories", new { name = "", color = "#FF0000" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("O nome não pode ser vazio.", problem.Detail);
    }

    [Fact]
    public async Task Update_ValidInput_Returns200WithUpdatedBody()
    {
        var id = Guid.NewGuid();
        var updated = new UpdateCategoryOutput(MakeCategory(name: "Diversão", color: "#00FF00"));
        UpdateCategoryInput? received = null;
        using var host = await CreateHostAsync(update: request =>
        {
            received = request;
            return updated;
        });
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/categories/{id}", new { name = "Diversao", color = "#0F0" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(id, received!.Id);
        Assert.Equal("Diversao", received.Name);
        Assert.Equal("#0F0", received.Color);
        var body = await ReadCategoryAsync(response);
        Assert.Equal("Diversão", body.Name);
        Assert.Equal("#00FF00", body.Color);
        Assert.Equal(["id", "createdAt", "updatedAt", "name", "color"], await ReadKeysAsync(response));
    }

    [Fact]
    public async Task Update_WithAnotherIdInTheBody_UsesTheOneOfTheRoute()
    {
        var id = Guid.NewGuid();
        UpdateCategoryInput? received = null;
        using var host = await CreateHostAsync(update: input =>
        {
            received = input;
            return new UpdateCategoryOutput(MakeCategory());
        });
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/categories/{id}", new { id = Guid.NewGuid(), name = "Lazer", color = "#0F0" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(id, received!.Id);
    }

    [Fact]
    public async Task Update_UnknownCategory_Returns404()
    {
        using var host = await CreateHostAsync(update: _ => throw new NotFoundException("Categoria não encontrada."));
        var client = host.GetTestClient();

        var response = await client.PutAsJsonAsync($"/api/categories/{Guid.NewGuid()}", new { name = "X", color = "#FFFFFF" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Delete_ExistingCategory_Returns204()
    {
        var id = Guid.NewGuid();
        Guid? deletedId = null;
        using var host = await CreateHostAsync(delete: input => deletedId = input.Id);
        var client = host.GetTestClient();

        var response = await client.DeleteAsync($"/api/categories/{id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(id, deletedId);
    }

    [Fact]
    public async Task Delete_CategoryHasTransactions_Returns400()
    {
        using var host = await CreateHostAsync(delete: _ =>
            throw new DomainException("A categoria possui transações associadas e não pode ser removida."));
        var client = host.GetTestClient();

        var response = await client.DeleteAsync($"/api/categories/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadProblemDetailsAsync(response);
        Assert.Equal("A categoria possui transações associadas e não pode ser removida.", problem.Detail);
    }

    [Fact]
    public async Task Delete_UnknownCategory_Returns404()
    {
        using var host = await CreateHostAsync(delete: _ => throw new NotFoundException("Categoria não encontrada."));

        var response = await host.GetTestClient().DeleteAsync($"/api/categories/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    private const string CategoryId = "11111111-1111-1111-1111-111111111111";
    private const string DestinationId = "22222222-2222-2222-2222-222222222222";

    [Theory]
    [InlineData("", false, null)]
    [InlineData("?deleteTransactions=true", true, null)]
    [InlineData("?deleteTransactions=True", true, null)]
    [InlineData("?deleteTransactions=false", false, null)]
    [InlineData("?DeleteTransactions=true", true, null)]
    [InlineData($"?moveTransactionsTo={DestinationId}", false, DestinationId)]
    [InlineData($"?movetransactionsto={DestinationId}", false, DestinationId)]
    [InlineData($"?moveTransactionsTo={CategoryId}", false, CategoryId)]
    [InlineData("?moveTransactionsTo=00000000-0000-0000-0000-000000000000", false, "00000000-0000-0000-0000-000000000000")]
    [InlineData($"?deleteTransactions=true&moveTransactionsTo={DestinationId}", true, DestinationId)]
    public async Task Delete_PassesTheChoiceToUseCase(string query, bool deleteTransactions, string? destination)
    {
        DeleteCategoryInput? received = null;
        using var host = await CreateHostAsync(delete: input => received = input);

        var response = await host.GetTestClient().DeleteAsync($"/api/categories/{CategoryId}{query}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(new DeleteCategoryInput(Guid.Parse(CategoryId), deleteTransactions, destination is null ? null : Guid.Parse(destination)), received);
    }

    [Theory]
    [InlineData("deleteTransactions=true&deleteTransactions=true", "deleteTransactions")]
    [InlineData("deleteTransactions=false&deleteTransactions=true", "deleteTransactions")]
    [InlineData("deleteTransactions=true&DeleteTransactions=true", "deleteTransactions")]
    [InlineData("deleteTransactions=", "deleteTransactions")]
    [InlineData("deleteTransactions", "deleteTransactions")]
    [InlineData("deleteTransactions=%20", "deleteTransactions")]
    [InlineData($"moveTransactionsTo={DestinationId}&moveTransactionsTo={DestinationId}", "moveTransactionsTo")]
    [InlineData($"moveTransactionsTo={DestinationId}&moveTransactionsTo={CategoryId}", "moveTransactionsTo")]
    [InlineData($"moveTransactionsTo={DestinationId}&MoveTransactionsTo={DestinationId}", "moveTransactionsTo")]
    [InlineData("moveTransactionsTo=", "moveTransactionsTo")]
    [InlineData("moveTransactionsTo", "moveTransactionsTo")]
    [InlineData("moveTransactionsTo=%20", "moveTransactionsTo")]
    public async Task Delete_RepeatedOrEmptyChoice_Returns400WithoutCallingUseCase(string query, string key)
    {
        var called = false;
        using var host = await CreateHostAsync(delete: _ => called = true);

        var response = await host.GetTestClient().DeleteAsync($"/api/categories/{CategoryId}?{query}");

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

        var response = await host.GetTestClient().DeleteAsync($"/api/categories/{CategoryId}?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.False(called);
        var problem = JsonSerializer.Deserialize<ValidationProblemDetails>(await response.Content.ReadAsStringAsync())!;
        Assert.Equal([key], problem.Errors.Keys);
    }

    [Fact]
    public async Task Delete_UseCaseRefusesTheChoice_Returns400()
    {
        using var host = await CreateHostAsync(delete: _ => throw new AppException("Categoria de destino não encontrada."));

        var response = await host.GetTestClient().DeleteAsync($"/api/categories/{CategoryId}?moveTransactionsTo={DestinationId}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Categoria de destino não encontrada.", (await ReadProblemDetailsAsync(response)).Detail);
    }

    [Fact]
    public async Task List_NoFilters_Returns200WithArray()
    {
        var outputs = new[] { MakeItem(name: "A"), MakeItem(name: "B") };
        using var host = await CreateHostAsync(list: _ => Paged(outputs));
        var client = host.GetTestClient();

        var response = await client.GetAsync("/api/categories");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadCategoriesAsync(response);
        Assert.Equal(2, body.Count);
    }

    [Fact]
    public async Task List_WithQueryParameters_BindsThemAndPassesToUseCase()
    {
        ListCategoriesInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        var response = await client.GetAsync(
            "/api/categories?name=Laz&withTransaction=true&dateRef=2026-09-01&orderBy=balance&asc=false");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotNull(captured);
        Assert.Equal("Laz", captured!.Name);
        Assert.True(captured.WithTransaction);
        Assert.Equal(new DateTime(2026, 9, 1), captured.DateRef!.Value.Date);
        Assert.Equal(CategoryOrderField.Balance, captured.OrderBy);
        Assert.False(captured.Asc);
    }

    [Fact]
    public async Task List_DefaultQueryParameters_OrdersByNameAscendingWithNoFilters()
    {
        ListCategoriesInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        await client.GetAsync("/api/categories");

        Assert.Null(captured!.Name);
        Assert.Null(captured.WithTransaction);
        Assert.Null(captured.DateRef);
        Assert.Equal(CategoryOrderField.Name, captured.OrderBy);
        Assert.True(captured.Asc);
    }

    [Theory]
    [InlineData("orderBy=invalid")]
    [InlineData("orderBy=99")]
    [InlineData("withTransaction=maybe")]
    [InlineData("dateRef=not-a-date")]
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

        var response = await client.GetAsync($"/api/categories?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.False(called);
    }

    [Fact]
    public async Task List_ItemsBringTheUsageAndWhetherTheCategoryCanBeDeleted()
    {
        using var host = await CreateHostAsync(list: _ => Paged(MakeItem()));

        var response = await host.GetTestClient().GetAsync("/api/categories");

        var item = JsonNode.Parse(await response.Content.ReadAsStringAsync())!["items"]![0]!.AsObject();
        Assert.Equal(["id", "createdAt", "updatedAt", "name", "color", "transactionCount", "balance", "canDelete"], item.Select(property => property.Key));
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

        var response = await client.GetAsync($"/api/categories?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = JsonSerializer.Deserialize<ValidationProblemDetails>(await response.Content.ReadAsStringAsync())!;
        Assert.Equal([key], problem.Errors.Keys);
        Assert.All(problem.Errors[key], message => Assert.DoesNotContain("Page", message, StringComparison.Ordinal));
    }

    [Fact]
    public async Task List_ReturnsTheItemsAndTheTotalTheUseCaseGives()
    {
        using var host = await CreateHostAsync(list: _ => new ListCategoriesOutput([MakeItem(name: "Lazer")], 27));
        var client = host.GetTestClient();

        var response = await client.GetAsync("/api/categories?page=3&pageSize=10");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var page = await ReadPageAsync(response);
        Assert.Equal(["Lazer"], page.Items.Select(c => c.Name));
        Assert.Equal(27, page.Total);
    }

    [Theory]
    [InlineData("", 1, 10)]
    [InlineData("?page=3&pageSize=25", 3, 25)]
    [InlineData("?Page=2&PageSize=25", 2, 25)]
    public async Task List_PassesThePageToUseCase(string query, int number, int size)
    {
        ListCategoriesInput? captured = null;
        using var host = await CreateHostAsync(list: input =>
        {
            captured = input;
            return Paged();
        });
        var client = host.GetTestClient();

        await client.GetAsync($"/api/categories{query}");

        Assert.Equal((number, size), (captured!.Page, captured.PageSize));
    }

    private sealed record PageBody(List<CategoryResponseBody> Items, int Total);

    private sealed record CategoryResponseBody(Guid Id, string Name, string Color, int TransactionCount, decimal Balance);

    private sealed class FakeCreateCategoryUseCase(Func<CreateCategoryInput, CreateCategoryOutput> handler) : ICreateCategoryUseCase
    {
        public Task<CreateCategoryOutput> Execute(CreateCategoryInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeUpdateCategoryUseCase(Func<UpdateCategoryInput, UpdateCategoryOutput> handler) : IUpdateCategoryUseCase
    {
        public Task<UpdateCategoryOutput> Execute(UpdateCategoryInput input) => Task.FromResult(handler(input));
    }

    private sealed class FakeDeleteCategoryUseCase(Action<DeleteCategoryInput> handler) : IDeleteCategoryUseCase
    {
        public Task Execute(DeleteCategoryInput input)
        {
            handler(input);
            return Task.CompletedTask;
        }
    }

    private sealed class FakeListCategoriesUseCase(Func<ListCategoriesInput, ListCategoriesOutput> handler) : IListCategoriesUseCase
    {
        public Task<ListCategoriesOutput> Execute(ListCategoriesInput input) => Task.FromResult(handler(input));
    }
}
