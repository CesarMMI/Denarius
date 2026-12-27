using System.Net;
using System.Reflection;
using System.Text.Json.Nodes;
using Denarius.Application;
using Denarius.Domain.Shared;
using Denarius.WebAPI.Binding;
using Denarius.WebAPI.Controllers;
using Denarius.WebAPI.Middleware;
using Denarius.WebAPI.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using DomainAccounts = Denarius.Domain.Accounts;
using DomainCategories = Denarius.Domain.Categories;
using DomainTransactions = Denarius.Domain.Transactions;

namespace Denarius.WebAPI.Tests.Binding;

/// <summary>
/// <c>dateRef</c> of the three lists: the forms it accepts and refuses, and the month that reaches the repository, with the real use
/// cases.
/// </summary>
public class DayQueryTests
{
    private const string Refusal = "O parâmetro dateRef é inválido.";

    private static readonly string[] Lists = ["api/accounts", "api/categories", "api/transactions"];

    private class FixedTime : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2026, 9, 10, 12, 0, 0, TimeSpan.Zero);
    }

    /// <summary>A repository with no rows, which keeps the query of the list asked.</summary>
    public class ListRepository : DispatchProxy
    {
        public List<object> Queries { get; set; } = [];

        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
        {
            Queries.Add(args![0]!);
            var page = targetMethod!.ReturnType.GetGenericArguments().Single();
            var items = Array.CreateInstance(page.GetGenericArguments().Single(), 0);
            return typeof(Task).GetMethod(nameof(Task.FromResult))!.MakeGenericMethod(page)
                .Invoke(null, [Activator.CreateInstance(page, items, 0)]);
        }
    }

    private static async Task<IHost> CreateHostAsync(List<object> queries) =>
        await new HostBuilder()
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    services.AddSingleton<TimeProvider>(new FixedTime());
                    services.AddApplication();
                    AddRepository<DomainAccounts.IAccountRepository>(services, queries);
                    AddRepository<DomainCategories.ICategoryRepository>(services, queries);
                    AddRepository<DomainTransactions.ITransactionRepository>(services, queries);
                    services.AddScoped(_ => DispatchProxy.Create<IUnitOfWork, ListRepository>());
                    services.AddErrorHandling();
                    services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries())
                        .UseInvalidRequestAnswers()
                        .AddApplicationPart(typeof(AccountsController).Assembly);
                });
                webHost.Configure(app =>
                {
                    app.UseExceptionHandler();
                    app.UseRouting();
                    app.UseEndpoints(endpoints => endpoints.MapControllers());
                });
            })
            .StartAsync();

    private static void AddRepository<T>(IServiceCollection services, List<object> queries) where T : class =>
        services.AddScoped(_ =>
        {
            var repository = DispatchProxy.Create<T, ListRepository>();
            ((ListRepository)(object)repository).Queries = queries;
            return repository;
        });

    /// <summary>The first day of the month that the list asked of its repository; <c>null</c> when it asked for no month.</summary>
    private static DateOnly? MonthOf(object query) => query switch
    {
        DomainAccounts.AccountListQuery accounts => accounts.MonthStart,
        DomainCategories.CategoryListQuery categories => categories.From,
        DomainTransactions.TransactionListQuery transactions => transactions.From,
        _ => throw new InvalidOperationException(query.GetType().Name)
    };

    private static async Task<DateOnly?> ListedMonthAsync(IHost host, List<object> queries, string route)
    {
        queries.Clear();
        using var response = await host.GetTestClient().GetAsync(route);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return MonthOf(Assert.Single(queries));
    }

    [Theory]
    [InlineData("2026-01-31", "2026-01-01")]
    [InlineData("2026-01-31T23:00:00-03:00", "2026-01-01")]
    [InlineData("2026-02-01T00:30:00+03:00", "2026-02-01")]
    [InlineData("2026-01-31T23:00:00Z", "2026-01-01")]
    [InlineData("2026-01-31T23:00:00", "2026-01-01")]
    [InlineData("2026-01-31T23:00", "2026-01-01")]
    [InlineData("2026-01-31T23:00:00.1234567-03:00", "2026-01-01")]
    [InlineData("0001-01-01", "0001-01-01")]
    [InlineData("0001-01-01T00:00:00", "0001-01-01")]
    [InlineData("9999-12-31", "9999-12-01")]
    [InlineData("9999-12-31T23:59:59", "9999-12-01")]
    public async Task DayWritten_FiltersByItsMonth(string dateRef, string month)
    {
        var queries = new List<object>();
        using var host = await CreateHostAsync(queries);

        foreach (var list in Lists)
            Assert.Equal(DateOnly.Parse(month), await ListedMonthAsync(host, queries, $"{list}?dateRef={Uri.EscapeDataString(dateRef)}"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("?dateRef=")]
    public async Task WithoutDay_EachListKeepsItsOwnRule(string query)
    {
        var queries = new List<object>();
        using var host = await CreateHostAsync(queries);

        Assert.Equal(new DateOnly(2026, 9, 1), await ListedMonthAsync(host, queries, $"api/accounts{query}"));
        Assert.Null(await ListedMonthAsync(host, queries, $"api/categories{query}"));
        Assert.Null(await ListedMonthAsync(host, queries, $"api/transactions{query}"));
    }

    [Fact]
    public async Task RepeatedDay_CountsTheFirst()
    {
        var queries = new List<object>();
        using var host = await CreateHostAsync(queries);

        foreach (var list in Lists)
            Assert.Equal(new DateOnly(2026, 1, 1), await ListedMonthAsync(host, queries, $"{list}?dateRef=2026-01-01&dateRef=x"));
    }

    [Theory]
    [InlineData("x")]
    [InlineData("01/02/2026")]
    [InlineData("31/01/2026")]
    [InlineData("2026-1-5")]
    [InlineData("2026-01")]
    [InlineData("20260131")]
    [InlineData("2026-02-30")]
    [InlineData("2026-01-31 10:00")]
    [InlineData("2026-01-31T")]
    [InlineData("2026-01-31Tlixo")]
    [InlineData("2026-01-31T10")]
    [InlineData("2026-01-31T25:00")]
    [InlineData("2026-01-31T10:00:00+99:00")]
    [InlineData("2026-01-31T10:00 PM")]
    [InlineData("2026-01-31T10:00 -03:00")]
    [InlineData(" 2026-01-31")]
    [InlineData("2026-01-31 ")]
    [InlineData("2026-01-31T10:00:00 ")]
    [InlineData("9999-12-31T23:59:59-03:00")]
    [InlineData("0001-01-01T00:00:00+03:00")]
    public async Task OtherForm_IsRefusedWithoutRepeatingIt(string dateRef)
    {
        var queries = new List<object>();
        using var host = await CreateHostAsync(queries);

        foreach (var list in Lists)
        {
            using var response = await host.GetTestClient().GetAsync($"{list}?dateRef={Uri.EscapeDataString(dateRef)}");
            var text = await response.Content.ReadAsStringAsync();

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            var problem = JsonNode.Parse(text)!;
            Assert.Equal(Refusal, (string?)problem["detail"]);
            var (field, reasons) = Assert.Single(problem["errors"]!.AsObject());
            Assert.Equal("dateRef", field);
            Assert.Equal(Refusal, (string?)Assert.Single(reasons!.AsArray()));
            if (dateRef.Length > 1)
                Assert.DoesNotContain(dateRef, text);
        }

        Assert.Empty(queries);
    }
}
