using Denarius.Application.Reports.GetCumulativeExpenseComparison;
using Denarius.Application.Reports.GetExpensesByCategory;
using Denarius.Application.Reports.GetIncomeVsExpense;
using Denarius.Application.Reports.GetMonthlySummary;
using Denarius.Application.Reports.ListMonthlyTransactions;
using Microsoft.AspNetCore.Mvc;

namespace Denarius.WebAPI.Controllers;

/// <summary>Each report covers a <c>yyyy-MM</c> month, the current one in São Paulo when omitted; an invalid month is a 400.</summary>
[ApiController]
[Route("api/[controller]")]
public class ReportsController(
    IGetMonthlySummaryUseCase getMonthlySummaryUseCase,
    IGetExpensesByCategoryUseCase getExpensesByCategoryUseCase,
    IGetIncomeVsExpenseUseCase getIncomeVsExpenseUseCase,
    IGetCumulativeExpenseComparisonUseCase getCumulativeExpenseComparisonUseCase,
    IListMonthlyTransactionsUseCase listMonthlyTransactionsUseCase) : ControllerBase
{
    [HttpGet("summary")]
    public async Task<ActionResult<GetMonthlySummaryOutput>> Summary([FromQuery] GetMonthlySummaryInput input)
    {
        var output = await getMonthlySummaryUseCase.Execute(input);
        return Ok(output);
    }

    [HttpGet("expensesByCategory")]
    public async Task<ActionResult<GetExpensesByCategoryOutput>> ExpensesByCategory([FromQuery] GetExpensesByCategoryInput input)
    {
        var output = await getExpensesByCategoryUseCase.Execute(input);
        return Ok(output);
    }

    [HttpGet("incomeVsExpense")]
    public async Task<ActionResult<IEnumerable<GetIncomeVsExpenseItemOutput>>> IncomeVsExpense([FromQuery] GetIncomeVsExpenseInput input)
    {
        var output = await getIncomeVsExpenseUseCase.Execute(input);
        return Ok(output);
    }

    [HttpGet("cumulativeExpenses")]
    public async Task<ActionResult<GetCumulativeExpenseComparisonOutput>> CumulativeExpenses([FromQuery] GetCumulativeExpenseComparisonInput input)
    {
        var output = await getCumulativeExpenseComparisonUseCase.Execute(input);
        return Ok(output);
    }

    [HttpGet("transactions")]
    public async Task<ActionResult<IEnumerable<ListMonthlyTransactionsItemOutput>>> Transactions([FromQuery] ListMonthlyTransactionsInput input)
    {
        var output = await listMonthlyTransactionsUseCase.Execute(input);
        return Ok(output);
    }
}
