using Denarius.Domain.Categories;

namespace Denarius.Application.Categories.List;

/// <summary>A category with the use of its transactions, as <see cref="ICategoryQueries.ListWithUsageAsync"/> gives it.</summary>
/// <param name="TransactionCount">How many transactions the category has in the range asked for.</param>
/// <param name="Balance">The sum of the values of those transactions.</param>
/// <param name="HasTransactions">Whether the category has any transaction, of any date.</param>
public record CategoryUsage(Category Category, int TransactionCount, decimal Balance, bool HasTransactions);
