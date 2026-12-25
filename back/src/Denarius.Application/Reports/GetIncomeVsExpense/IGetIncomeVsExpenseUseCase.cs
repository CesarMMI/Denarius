using Denarius.Application.Shared;

namespace Denarius.Application.Reports.GetIncomeVsExpense;

public interface IGetIncomeVsExpenseUseCase : IUseCase<GetIncomeVsExpenseInput, Task<IEnumerable<GetIncomeVsExpenseItemOutput>>>
{
}
