using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Persistence;
using Denarius.Infrastructure.Queries;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Repositories;

public class TransactionRepository(DenariusDbContext context) : Repository<Transaction>(context), ITransactionRepository
{
    public async Task<IReadOnlyList<Transaction>> ListForDuplicateCheckAsync(IReadOnlyCollection<Guid> accountIds, DateOnly from, DateOnly to, IReadOnlyCollection<decimal> values)
    {
        return await Context.Set<Transaction>()
            .AsNoTracking()
            .Where(t => accountIds.Contains(t.AccountId) && t.Date >= from && t.Date <= to && values.Contains(t.Value.Amount))
            .OrderBy(t => t.CreatedAt)
            .ThenById(t => t.Id)
            .ToListAsync();
    }

    public async Task<int> DeleteByIdsAsync(IReadOnlyCollection<Guid> ids)
    {
        return await Context.Set<Transaction>().Where(t => ids.Contains(t.Id)).ExecuteDeleteAsync();
    }

    public async Task DeleteByAccountIdAsync(Guid accountId)
    {
        await Context.Set<Transaction>().Where(t => t.AccountId == accountId).ExecuteDeleteAsync();
    }

    public async Task MoveToAccountAsync(Guid accountId, Guid destinationId)
    {
        var updatedAt = DateTime.UtcNow;

        await Context.Set<Transaction>()
            .Where(t => t.AccountId == accountId)
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(t => t.AccountId, destinationId)
                .SetProperty(t => t.UpdatedAt, updatedAt));
    }

    public async Task DeleteByCategoryIdAsync(Guid categoryId)
    {
        await Context.Set<Transaction>().Where(t => t.CategoryId == categoryId).ExecuteDeleteAsync();
    }

    public async Task MoveToCategoryAsync(Guid categoryId, Guid destinationId)
    {
        var updatedAt = DateTime.UtcNow;

        await Context.Set<Transaction>()
            .Where(t => t.CategoryId == categoryId)
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(t => t.CategoryId, destinationId)
                .SetProperty(t => t.UpdatedAt, updatedAt));
    }

    public async Task<bool> ExistsByCategoryIdAsync(Guid categoryId)
    {
        return await Context.Set<Transaction>().AnyAsync(t => t.CategoryId == categoryId);
    }

    public async Task<bool> ExistsByAccountIdAsync(Guid accountId)
    {
        return await Context.Set<Transaction>().AnyAsync(t => t.AccountId == accountId);
    }
}
