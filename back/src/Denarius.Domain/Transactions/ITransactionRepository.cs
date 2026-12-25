using Denarius.Domain.Categories;
using Denarius.Domain.Shared;

namespace Denarius.Domain.Transactions;

public interface ITransactionRepository : IRepository<Transaction>
{
    Task<IEnumerable<Transaction>> GetAllAsync();

    /// <summary>One page of the transactions that meet every filter of the query, in the order it asks for, and their total.</summary>
    Task<PagedResult<Transaction>> ListAsync(TransactionListQuery query, Page page);

    Task<bool> ExistsByCategoryIdAsync(Guid categoryId);

    Task<bool> ExistsByAccountIdAsync(Guid accountId);

    /// <summary>
    /// The transactions of the given accounts, dated from day <paramref name="from"/> through day <paramref name="to"/>
    /// and with one of the given values, from the first registered to the last (then by id).
    /// </summary>
    Task<IReadOnlyList<Transaction>> ListForDuplicateCheckAsync(IReadOnlyCollection<Guid> accountIds, DateOnly from, DateOnly to, IReadOnlyCollection<decimal> values);

    /// <summary>
    /// Deletes the transactions with the given ids in a single command and returns how many it deleted; ids with no
    /// transaction are ignored. It does not go through the unit of work.
    /// </summary>
    Task<int> DeleteByIdsAsync(IReadOnlyCollection<Guid> ids);

    // The report queries add up the transactions dated from `from` up to, but excluding, `to`, and give money out
    // (negative values) as a positive amount.

    /// <summary>The money in and out of each month that has transactions.</summary>
    Task<IEnumerable<(int Year, int Month, decimal Income, decimal Expense)>> SumByMonthAsync(DateOnly from, DateOnly to);

    /// <summary>The money out of each category that has expenses.</summary>
    Task<IEnumerable<(Category Category, decimal Expense)>> SumExpensesByCategoryAsync(DateOnly from, DateOnly to);

    /// <summary>The money out of each day that has expenses.</summary>
    Task<IEnumerable<(DateOnly Date, decimal Expense)>> SumExpensesByDayAsync(DateOnly from, DateOnly to);

    /// <summary>Each transaction, with its category.</summary>
    Task<IEnumerable<(Transaction Transaction, Category Category)>> GetWithCategoryAsync(DateOnly from, DateOnly to);
}
