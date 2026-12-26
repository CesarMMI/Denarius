using Denarius.Application.Reports;
using Denarius.Application.Shared;
using Denarius.Domain.Categories;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Persistence;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Reports;

public class ReportQueries(DenariusDbContext context) : IReportQueries
{
    public async Task<IReadOnlyList<MonthTotals>> SumByMonthAsync(DateOnly from, DateOnly to) =>
        await DatedBetween(from, to)
            .GroupBy(t => new { t.Date.Year, t.Date.Month })
            .Select(g => new MonthTotals(
                new YearMonth(g.Key.Year, g.Key.Month),
                g.Sum(t => t.Value.Amount > 0 ? t.Value.Amount : 0),
                -g.Sum(t => t.Value.Amount < 0 ? t.Value.Amount : 0)))
            .ToListAsync();

    public async Task<IReadOnlyList<CategoryExpense>> SumExpensesByCategoryAsync(DateOnly from, DateOnly to) =>
        await DatedBetween(from, to)
            .Where(t => t.Value.Amount < 0)
            .GroupBy(t => t.CategoryId)
            .Select(g => new { CategoryId = g.Key, Expense = -g.Sum(t => t.Value.Amount) })
            .Join(context.Set<Category>(), e => e.CategoryId, c => c.Id, (e, c) => new { Category = c, e.Expense })
            .OrderByDescending(e => e.Expense)
            .ThenBy(e => EF.Functions.Collate(e.Category.Name.Value, DenariusDbContext.PortugueseCollation))
            .ThenBy(e => e.Category.CreatedAt)
            .ThenById(e => e.Category.Id)
            .Select(e => new CategoryExpense(e.Category.Id, e.Category.Name.Value, e.Category.Color.HexCode, e.Expense))
            .ToListAsync();

    public async Task<IReadOnlyList<DayExpense>> SumExpensesByDayAsync(DateOnly from, DateOnly to) =>
        await DatedBetween(from, to)
            .Where(t => t.Value.Amount < 0)
            .GroupBy(t => t.Date)
            .Select(g => new DayExpense(g.Key, -g.Sum(t => t.Value.Amount)))
            .ToListAsync();

    public async Task<IReadOnlyList<ReportTransaction>> ListTransactionsAsync(DateOnly from, DateOnly to) =>
        await DatedBetween(from, to)
            .Join(context.Set<Category>(), t => t.CategoryId, c => c.Id, (t, c) => new { Transaction = t, Category = c })
            .OrderByDescending(x => x.Transaction.Date)
            .ThenByDescending(x => x.Transaction.CreatedAt)
            .ThenById(x => x.Transaction.Id)
            .Select(x => new ReportTransaction(
                x.Transaction.Id,
                x.Transaction.Date,
                x.Transaction.Description.Value,
                x.Transaction.Value.Amount,
                x.Category.Name.Value,
                x.Category.Color.HexCode))
            .ToListAsync();

    private IQueryable<Transaction> DatedBetween(DateOnly from, DateOnly to) =>
        context.Set<Transaction>().AsNoTracking().Where(t => t.Date >= from && t.Date <= to);
}
