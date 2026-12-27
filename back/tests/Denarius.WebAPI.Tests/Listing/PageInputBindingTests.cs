using System.Net;
using System.Reflection;
using System.Text.Json;
using Denarius.Application.Shared;
using Denarius.WebAPI.Binding;
using Denarius.WebAPI.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ApplicationParts;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Denarius.WebAPI.Tests.Listing;

public enum ListingTestOrderField
{
    Name,
    Value
}

public class PageInputBindingTests
{
    /// <summary>
    /// A list with nothing behind it: it echoes what it received, so the tests check only the binding and the validation.
    /// Nested, so MVC does not discover it in the other hosts of this assembly; <see cref="OnlyListingTestController"/> adds it here.
    /// </summary>
    [ApiController]
    [Route("api/listingTest")]
    public class ListingTestController : ControllerBase
    {
        [HttpGet]
        public ActionResult<object> List([FromQuery] ListingTestInput input) =>
            Ok(new { Number = input.Page, Size = input.PageSize, OrderBy = input.OrderBy.ToString(), input.Asc });
    }

    public record ListingTestInput : PageInput
    {
        public ListingTestOrderField OrderBy { get; init; } = ListingTestOrderField.Name;
        public bool Asc { get; init; } = true;
    }

    private class OnlyListingTestController : IApplicationFeatureProvider<ControllerFeature>
    {
        public void PopulateFeature(IEnumerable<ApplicationPart> parts, ControllerFeature feature) =>
            feature.Controllers.Add(typeof(ListingTestController).GetTypeInfo());
    }

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private record Echo(int Number, int Size, string OrderBy, bool Asc);

    private record ValidationProblem(int Status, Dictionary<string, string[]> Errors);

    private static async Task<IHost> CreateHostAsync() =>
        await new HostBuilder()
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    services.AddProblemDetails();
                    services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries())
                        .UseInvalidRequestAnswers()
                        .ConfigureApplicationPartManager(manager =>
                        {
                            manager.ApplicationParts.Clear();
                            manager.FeatureProviders.Add(new OnlyListingTestController());
                        });
                });
                webHost.Configure(app =>
                {
                    app.UseRouting();
                    app.UseEndpoints(endpoints => endpoints.MapControllers());
                });
            })
            .StartAsync();

    private static async Task<HttpResponseMessage> GetAsync(string query)
    {
        using var host = await CreateHostAsync();
        return await host.GetTestClient().GetAsync($"/api/listingTest{query}");
    }

    private static async Task<Echo> ReadEchoAsync(HttpResponseMessage response) =>
        JsonSerializer.Deserialize<Echo>(await response.Content.ReadAsStringAsync(), JsonOptions)!;

    [Fact]
    public void Defaults_AreTheFirstPageWithTheDefaultSize()
    {
        var input = new ListingTestInput();

        Assert.Equal((1, PageInput.DefaultSize), (input.Page, input.PageSize));
    }

    [Fact]
    public async Task List_WithoutPageParameters_UsesPageOneAndSizeTen()
    {
        var response = await GetAsync("");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var echo = await ReadEchoAsync(response);
        Assert.Equal(1, echo.Number);
        Assert.Equal(10, echo.Size);
    }

    [Theory]
    [InlineData("?page=3&pageSize=25", 3, 25)]
    [InlineData("?PAGE=2&PageSize=1", 2, 1)]
    [InlineData("?page=2147483647&pageSize=100", int.MaxValue, 100)]
    [InlineData("?pageSize=50", 1, 50)]
    [InlineData("?page=4", 4, 10)]
    public async Task List_WithPageParameters_BindsThem(string query, int number, int size)
    {
        var response = await GetAsync(query);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var echo = await ReadEchoAsync(response);
        Assert.Equal(number, echo.Number);
        Assert.Equal(size, echo.Size);
    }

    [Theory]
    [InlineData("?page=0", "page")]
    [InlineData("?page=-1", "page")]
    [InlineData("?page=2147483648", "page")]
    [InlineData("?page=abc", "page")]
    [InlineData("?page=1.5", "page")]
    [InlineData("?pageSize=0", "pageSize")]
    [InlineData("?pageSize=101", "pageSize")]
    [InlineData("?pageSize=abc", "pageSize")]
    [InlineData("?orderBy=invalid", "orderBy")]
    [InlineData("?orderBy=99", "orderBy")]
    [InlineData("?asc=maybe", "asc")]
    public async Task List_InvalidParameter_Returns400NamingIt(string query, string parameter)
    {
        var response = await GetAsync(query);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = JsonSerializer.Deserialize<ValidationProblem>(await response.Content.ReadAsStringAsync(), JsonOptions)!;
        Assert.Contains(problem.Errors.Keys, key => key.Equals(parameter, StringComparison.OrdinalIgnoreCase));
    }

    [Theory]
    [InlineData("?orderBy=value&asc=false", "Value", false)]
    [InlineData("?orderBy=NAME", "Name", true)]
    public async Task List_DefinedOrderField_IsAccepted(string query, string orderBy, bool asc)
    {
        var response = await GetAsync(query);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var echo = await ReadEchoAsync(response);
        Assert.Equal(orderBy, echo.OrderBy);
        Assert.Equal(asc, echo.Asc);
    }
}
