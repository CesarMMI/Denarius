using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Microsoft.EntityFrameworkCore;

namespace Denarius.Infrastructure.Tests.Persistence;

/// <summary>
/// The creation and update times that an entity has in memory, which the API answers after a write, are the ones the database gives back.
/// </summary>
public class RecordTimesTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>
{
    [Fact]
    public async Task CreatedAndEditedEntities_HaveTheTimesOfTheDatabase()
    {
        await using var context = fixture.CreateContext();
        var entities = new List<Entity>();
        // Several of each: one time in ten the clock has nothing for the database to drop.
        for (var i = 0; i < 5; i++)
        {
            var account = new Account(new Name("Carteira"), new Color("#FF0000"));
            var category = new Category(new Name("Mercado"), new Color("#FF0000"));
            var transaction = new Transaction(new Description("Compras"), new DateOnly(2026, 3, 1), new Money(10m), category.Id, account.Id);
            var layout = new DelimitedTextImportLayout(new Name("Extrato"), null, null, Reading());
            entities.AddRange([account, category, transaction, layout]);
        }

        context.AddRange(entities);
        await context.SaveChangesAsync();
        await AssertTimesOfTheDatabaseAsync(entities);

        foreach (var entity in entities)
            Edit(entity);
        await context.SaveChangesAsync();
        await AssertTimesOfTheDatabaseAsync(entities);
    }

    private static void Edit(Entity entity)
    {
        switch (entity)
        {
            case Account account:
                account.Update(new Name("Banco"), account.Color);
                break;
            case Category category:
                category.Update(new Name("Feira"), category.Color);
                break;
            case Transaction transaction:
                transaction.Update(new Description("Feira"), transaction.Date, transaction.Value, transaction.CategoryId, transaction.AccountId);
                break;
            case DelimitedTextImportLayout layout:
                layout.Update(new Name("Fatura"), null, null, Reading());
                break;
            default:
                throw new InvalidOperationException(entity.GetType().Name);
        }
    }

    private async Task AssertTimesOfTheDatabaseAsync(List<Entity> entities)
    {
        await using var context = fixture.CreateContext();
        var saved = new List<Entity>();
        saved.AddRange(await context.Accounts.AsNoTracking().ToListAsync());
        saved.AddRange(await context.Categories.AsNoTracking().ToListAsync());
        saved.AddRange(await context.Transactions.AsNoTracking().ToListAsync());
        saved.AddRange(await context.Set<ImportLayout>().AsNoTracking().ToListAsync());

        Assert.Equal(
            entities.Select(e => (e.Id, e.CreatedAt, e.UpdatedAt)),
            entities.Select(e => saved.Single(s => s.Id == e.Id)).Select(s => (s.Id, s.CreatedAt, s.UpdatedAt)));
    }

    private static DelimitedTextReading Reading() => new(";", 3, 0, false, false,
    [
        new ImportLayoutField(1, ImportFieldDestination.Date, ImportDateFormat.DayMonthYear),
        new ImportLayoutField(2, ImportFieldDestination.Description),
        new ImportLayoutField(3, ImportFieldDestination.Value, valueFormat: ImportValueFormat.CommaDecimal)
    ]);
}
