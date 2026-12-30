using Denarius.Domain.Imports;
using Denarius.Infrastructure.Persistence;

namespace Denarius.Infrastructure.Repositories;

public class ImportLayoutRepository(DenariusDbContext context) : Repository<ImportLayout>(context), IImportLayoutRepository;
