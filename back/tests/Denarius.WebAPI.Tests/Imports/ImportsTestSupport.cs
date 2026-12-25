using System.Text.Json.Nodes;
using Denarius.WebAPI.Controllers;
using Denarius.WebAPI.Middleware;
using Denarius.WebAPI.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Denarius.WebAPI.Tests.Imports;

/// <summary>What the two import controller test classes share: the host, a valid definition and the JSON edits.</summary>
internal static class ImportsTestSupport
{
    public const string ValidReadingJson = """
        {"format":"delimitedText","delimitedText":{"separator":";","columnCount":3},"skippedLines":1,"hasHeader":true,"invertSign":false,
         "fields":[{"position":1,"destination":"date","dateFormat":"dayMonthYear"},{"position":2,"destination":"description"},{"position":3,"destination":"value","valueFormat":"commaDecimal"}]}
        """;

    /// <summary>The fields of <see cref="ValidReadingJson"/> without the description one.</summary>
    public const string FieldsWithoutDescriptionJson = """
        [{"position":1,"destination":"date","dateFormat":"dayMonthYear"},{"position":3,"destination":"value","valueFormat":"commaDecimal"}]
        """;

    public static readonly string ValidLayoutJson = $$"""{"name":"Extrato TXT","defaultCategoryId":null,"defaultAccountId":null,"reading":{{ValidReadingJson}}}""";

    public static async Task<IHost> CreateHostAsync(Action<IServiceCollection> configure, ILoggerProvider? loggerProvider = null, Action<IApplicationBuilder>? beforeRouting = null)
    {
        return await new HostBuilder()
            .ConfigureLogging(logging =>
            {
                logging.ClearProviders();
                if (loggerProvider is not null)
                    logging.AddProvider(loggerProvider);
            })
            .ConfigureWebHost(webHost =>
            {
                webHost.UseTestServer();
                webHost.ConfigureServices(services =>
                {
                    configure(services);
                    services.AddExceptionHandler<GlobalExceptionHandler>();
                    services.AddProblemDetails();
                    services.AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries()).AddApplicationPart(typeof(ImportsController).Assembly);
                });
                webHost.Configure(app =>
                {
                    app.UseExceptionHandler();
                    beforeRouting?.Invoke(app);
                    app.UseRouting();
                    app.UseEndpoints(endpoints => endpoints.MapControllers());
                });
            })
            .StartAsync();
    }

    /// <summary>The JSON without the property at the path (segments separated by <c>/</c>; a number is an array index).</summary>
    public static string Without(string json, string path) => Edit(json, path, remove: true, value: null);

    /// <summary>The JSON with the value at the path replaced.</summary>
    public static string With(string json, string path, JsonNode? value) => Edit(json, path, remove: false, value);

    private static string Edit(string json, string path, bool remove, JsonNode? value)
    {
        var root = JsonNode.Parse(json)!;
        var segments = path.Split('/');
        var node = root;
        foreach (var segment in segments[..^1])
            node = int.TryParse(segment, out var index) ? node[index]! : node[segment]!;

        var last = segments[^1];
        if (remove)
            ((JsonObject)node).Remove(last);
        else if (int.TryParse(last, out var lastIndex))
            node[lastIndex] = value;
        else
            node[last] = value;

        return root.ToJsonString();
    }
}
