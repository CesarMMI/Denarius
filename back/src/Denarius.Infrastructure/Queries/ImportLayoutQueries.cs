using Denarius.Application.Imports.Layouts.List;
using Denarius.Application.Shared;
using Denarius.Domain.Imports;
using Denarius.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Queries;

public class ImportLayoutQueries(DenariusDbContext context) : IImportLayoutQueries
{
    public Task<PagedResult<ImportLayout>> ListAsync(Page page) =>
        context.Set<ImportLayout>()
            .AsNoTracking()
            .OrderBy(l => EF.Functions.Collate(l.Name.Value, DenariusDbContext.PortugueseCollation))
            .ThenBy(l => l.CreatedAt)
            .ThenById(l => l.Id)
            .ToPagedResultAsync(page);
}
