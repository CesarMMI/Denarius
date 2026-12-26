namespace Denarius.Application.Categories.Delete;

/// <summary>
/// The category to delete and what to do with its transactions: delete them too, or move them to another category. At most one of
/// the two, and, for a category with transactions, one of them.
/// </summary>
public record DeleteCategoryInput(Guid Id, bool DeleteTransactions = false, Guid? MoveTransactionsTo = null);
