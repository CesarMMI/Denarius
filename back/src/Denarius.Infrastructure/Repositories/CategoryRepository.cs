using Denarius.Domain.Categories;
using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Repositories;

public class CategoryRepository(DenariusDbContext context) : Repository<Category>(context), ICategoryRepository
{
    // The interpolated ids are sent as parameters.
    public Task LockForDeletionAsync(Guid id, Guid? destinationId) => DeletionLock.TakeAsync(
        id,
        destinationId,
        deleted => Context.Database.ExecuteSqlAsync($"""SELECT 1 FROM "Categories" WHERE "Id" = {deleted} FOR UPDATE"""),
        destination => Context.Database.ExecuteSqlAsync($"""SELECT 1 FROM "Categories" WHERE "Id" = {destination} FOR KEY SHARE"""));
}
