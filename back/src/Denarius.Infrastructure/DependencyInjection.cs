using Denarius.Application.Imports.Preview;
using Denarius.Application.Reports;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Imports;
using Denarius.Infrastructure.Persistence;
using Denarius.Infrastructure.Reports;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Denarius.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DenariusDb") ?? throw new InvalidOperationException("Connection string 'DenariusDb' não foi configurada.");

        services.AddDbContext<DenariusDbContext>(options => options.UseNpgsql(connectionString));

        services.AddScoped<ICategoryRepository, CategoryRepository>();
        services.AddScoped<ITransactionRepository, TransactionRepository>();
        services.AddScoped<IAccountRepository, AccountRepository>();
        services.AddScoped<IImportLayoutRepository, ImportLayoutRepository>();
        services.AddScoped<IReportQueries, ReportQueries>();
        services.AddSingleton<IDelimitedTextReader, DelimitedTextReader>();
        services.AddScoped<IUnitOfWork, UnitOfWork>();

        return services;
    }
}
