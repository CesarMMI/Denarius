using Denarius.Application;
using Denarius.Infrastructure;
using Denarius.WebAPI.Binding;
using Denarius.WebAPI.Cors;
using Denarius.WebAPI.Middleware;
using Denarius.WebAPI.OpenApi;
using Denarius.WebAPI.Routing;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddApplication()
    .AddInfrastructure(builder.Configuration)
    .AddCorsPolicy(builder.Configuration)
    .AddControllers(options => options.UseCamelCaseRoutes().UseCamelCaseQueries())
    .UseFixedJsonErrors();

builder.Services
    .AddExceptionHandler<GlobalExceptionHandler>()
    .AddProblemDetails()
    .AddOpenApiDocument();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseExceptionHandler();
app.UseCors();

if (!app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}

app.UseAuthorization();

app.MapControllers();

app.Run();
