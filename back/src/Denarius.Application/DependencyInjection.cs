using Denarius.Application.Accounts.Create;
using Denarius.Application.Accounts.Delete;
using Denarius.Application.Accounts.List;
using Denarius.Application.Accounts.Update;
using Denarius.Application.Categories.Create;
using Denarius.Application.Categories.Delete;
using Denarius.Application.Categories.List;
using Denarius.Application.Categories.Update;
using Denarius.Application.Imports.Layouts.Create;
using Denarius.Application.Imports.Layouts.Delete;
using Denarius.Application.Imports.Layouts.Get;
using Denarius.Application.Imports.Layouts.List;
using Denarius.Application.Imports.Layouts.Update;
using Denarius.Application.Imports.Preview;
using Denarius.Application.Reports.GetCumulativeExpenseComparison;
using Denarius.Application.Reports.GetExpensesByCategory;
using Denarius.Application.Reports.GetIncomeVsExpense;
using Denarius.Application.Reports.GetMonthlySummary;
using Denarius.Application.Reports.ListMonthlyTransactions;
using Denarius.Application.Transactions;
using Denarius.Application.Transactions.CheckBatch;
using Denarius.Application.Transactions.Create;
using Denarius.Application.Transactions.CreateBatch;
using Denarius.Application.Transactions.Delete;
using Denarius.Application.Transactions.DeleteBatch;
using Denarius.Application.Transactions.List;
using Denarius.Application.Transactions.Update;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Denarius.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.TryAddSingleton(TimeProvider.System);

        services.AddScoped<ICreateCategoryUseCase, CreateCategoryUseCase>();
        services.AddScoped<IUpdateCategoryUseCase, UpdateCategoryUseCase>();
        services.AddScoped<IDeleteCategoryUseCase, DeleteCategoryUseCase>();
        services.AddScoped<IListCategoriesUseCase, ListCategoriesUseCase>();

        services.AddScoped<ICreateAccountUseCase, CreateAccountUseCase>();
        services.AddScoped<IUpdateAccountUseCase, UpdateAccountUseCase>();
        services.AddScoped<IDeleteAccountUseCase, DeleteAccountUseCase>();
        services.AddScoped<IListAccountsUseCase, ListAccountsUseCase>();

        services.AddScoped<ICreateTransactionUseCase, CreateTransactionUseCase>();
        services.AddScoped<IUpdateTransactionUseCase, UpdateTransactionUseCase>();
        services.AddScoped<IDeleteTransactionUseCase, DeleteTransactionUseCase>();
        services.AddScoped<IListTransactionsUseCase, ListTransactionsUseCase>();
        services.AddScoped<ICreateTransactionBatchUseCase, CreateTransactionBatchUseCase>();
        services.AddScoped<ICheckTransactionBatchUseCase, CheckTransactionBatchUseCase>();
        services.AddScoped<IDeleteTransactionBatchUseCase, DeleteTransactionBatchUseCase>();

        services.AddScoped<ICreateImportLayoutUseCase, CreateImportLayoutUseCase>();
        services.AddScoped<IUpdateImportLayoutUseCase, UpdateImportLayoutUseCase>();
        services.AddScoped<IDeleteImportLayoutUseCase, DeleteImportLayoutUseCase>();
        services.AddScoped<IGetImportLayoutUseCase, GetImportLayoutUseCase>();
        services.AddScoped<IListImportLayoutsUseCase, ListImportLayoutsUseCase>();
        services.AddScoped<IPreviewImportUseCase, PreviewImportUseCase>();
        services.AddScoped<TransactionDuplicateMatcher>();

        services.AddScoped<IGetMonthlySummaryUseCase, GetMonthlySummaryUseCase>();
        services.AddScoped<IGetExpensesByCategoryUseCase, GetExpensesByCategoryUseCase>();
        services.AddScoped<IGetIncomeVsExpenseUseCase, GetIncomeVsExpenseUseCase>();
        services.AddScoped<IGetCumulativeExpenseComparisonUseCase, GetCumulativeExpenseComparisonUseCase>();
        services.AddScoped<IListMonthlyTransactionsUseCase, ListMonthlyTransactionsUseCase>();

        return services;
    }
}
