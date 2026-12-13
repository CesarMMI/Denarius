using Denarius.Domain.Imports;
using Denarius.Domain.Repositories;
using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Repositories;

public class ImportLayoutRepository(DenariusDbContext context) : Repository<ImportLayout>(context), IImportLayoutRepository
{
    public Task<PagedResult<ImportLayout>> ListAsync(Page page) =>
        Context.Set<ImportLayout>()
            .AsNoTracking()
            .OrderBy(l => EF.Functions.Collate(l.Name, DenariusDbContext.PortugueseCollation))
            .ThenBy(l => l.CreatedAt)
            .ThenById(l => l.Id)
            .ToPagedResultAsync(page);
}
