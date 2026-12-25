using System.Text;
using Denarius.Application;
using Denarius.Application.Imports;
using Denarius.Application.Imports.Layouts.Delete;
using Denarius.Application.Imports.Layouts.Get;
using Denarius.Application.Imports.Layouts.List;
using Denarius.Application.Imports.Layouts.Update;
using Denarius.Application.Imports.Preview;
using Denarius.Domain.Accounts;
using Denarius.Domain.Categories;
using Denarius.Domain.Imports;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;
using Denarius.Infrastructure.Imports;
using Denarius.Infrastructure.Persistence;
using Denarius.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using DomainDateFormat = Denarius.Domain.Imports.ImportDateFormat;
using DomainDestination = Denarius.Domain.Imports.ImportFieldDestination;
using DomainValueFormat = Denarius.Domain.Imports.ImportValueFormat;
using InputDateFormat = Denarius.Application.Imports.ImportDateFormat;
using InputDestination = Denarius.Application.Imports.ImportFieldDestination;
using InputFormat = Denarius.Application.Imports.ImportFormat;
using InputValueFormat = Denarius.Application.Imports.ImportValueFormat;

namespace Denarius.Infrastructure.Tests.Persistence;

/// <summary>
/// A layout saved without a description field, from before the field became required, with the real use cases against the database:
/// it is kept and shown as saved, and the rule applies only when it is edited or its definition reads a file.
/// </summary>
public class LayoutWithoutDescriptionTests(PostgreSqlFixture fixture) : IClassFixture<PostgreSqlFixture>, IAsyncLifetime
{
    private const string Message = "O layout deve ter exatamente um campo de descrição.";

    private static readonly ImportLayoutFieldInput DateField = new(1, InputDestination.Date, InputDateFormat.DayMonthYear);
    private static readonly ImportLayoutFieldInput DescriptionField = new(2, InputDestination.Description);
    private static readonly ImportLayoutFieldInput ValueField = new(3, InputDestination.Value, ValueFormat: InputValueFormat.CommaDecimal);

    private Guid _oldId;
    private Guid _completeId;

    /// <summary>The old layout ("Antigo") cannot be built by the domain anymore: its description field is removed by SQL.</summary>
    public async Task InitializeAsync()
    {
        await using var context = fixture.CreateContext();
        await context.Database.ExecuteSqlRawAsync("""TRUNCATE TABLE "ImportLayouts" CASCADE""");

        var old = Layout("Antigo");
        var complete = Layout("Completo");
        context.AddRange(old, complete);
        await context.SaveChangesAsync();
        await context.Database.ExecuteSqlAsync($"""DELETE FROM "ImportLayoutFields" WHERE "ImportLayoutId" = {old.Id} AND "Destination" = 'Description'""");

        (_oldId, _completeId) = (old.Id, complete.Id);
    }

    public Task DisposeAsync() => Task.CompletedTask;

    private static DelimitedTextImportLayout Layout(string name) => new(new Name(name), null, null, new DelimitedTextReading(";", 3, 0, false, false,
    [
        new(1, DomainDestination.Date, DomainDateFormat.DayMonthYear),
        new(2, DomainDestination.Description),
        new(3, DomainDestination.Value, valueFormat: DomainValueFormat.CommaDecimal)
    ]));

    /// <summary>Runs the use case with the real repositories and the real reader of files.</summary>
    private async Task<TOutput> RunAsync<TUseCase, TOutput>(Func<TUseCase, Task<TOutput>> execute) where TUseCase : notnull
    {
        await using var context = fixture.CreateContext();
        var services = new ServiceCollection().AddApplication();
        services.AddSingleton<IDelimitedTextReader, DelimitedTextReader>();
        services.AddScoped<IAccountRepository>(_ => new AccountRepository(context));
        services.AddScoped<ICategoryRepository>(_ => new CategoryRepository(context));
        services.AddScoped<ITransactionRepository>(_ => new TransactionRepository(context));
        services.AddScoped<IImportLayoutRepository>(_ => new ImportLayoutRepository(context));
        services.AddScoped<IUnitOfWork>(_ => new UnitOfWork(context));
        await using var provider = services.BuildServiceProvider();
        await using var scope = provider.CreateAsyncScope();

        return await execute(scope.ServiceProvider.GetRequiredService<TUseCase>());
    }

    private Task<GetImportLayoutOutput> GetAsync(Guid id) =>
        RunAsync<IGetImportLayoutUseCase, GetImportLayoutOutput>(u => u.Execute(new GetImportLayoutInput(id)));

    private Task<ListImportLayoutsOutput> ListAsync() =>
        RunAsync<IListImportLayoutsUseCase, ListImportLayoutsOutput>(u => u.Execute(new ListImportLayoutsInput()));

    private Task<UpdateImportLayoutOutput> UpdateAsync(ImportReadingInput reading) =>
        RunAsync<IUpdateImportLayoutUseCase, UpdateImportLayoutOutput>(u => u.Execute(new UpdateImportLayoutInput("Novo", null, null, reading) { Id = _oldId }));

    private Task<PreviewImportOutput> PreviewAsync(ImportReadingInput reading) =>
        RunAsync<IPreviewImportUseCase, PreviewImportOutput>(u => u.Execute(
            new PreviewImportInput(new MemoryStream(Encoding.UTF8.GetBytes("05/11/2026;PADARIA;-42,90\r\n")), reading, null)));

    private static void AssertSaved(ImportReadingInput reading, params ImportLayoutFieldInput[] fields)
    {
        Assert.Equal(InputFormat.DelimitedText, reading.Format);
        Assert.Equal(new DelimitedTextOptionsInput(";", 3), reading.DelimitedText);
        Assert.Equal((0, false, false), (reading.SkippedLines, reading.HasHeader, reading.InvertSign));
        Assert.Equal(fields, reading.Fields);
    }

    [Fact]
    public async Task List_ReturnsTheOldLayoutAsSavedAndTheOthers()
    {
        var output = await ListAsync();

        Assert.Equal(2, output.Total);
        Assert.Equal([_oldId, _completeId], output.Items.Select(item => item.Id));
        AssertSaved(output.Items[0].Reading, DateField, ValueField);
        AssertSaved(output.Items[1].Reading, DateField, DescriptionField, ValueField);
    }

    [Fact]
    public async Task Get_ReturnsTheOldLayoutAsSaved()
    {
        var output = await GetAsync(_oldId);

        Assert.Equal("Antigo", output.Name);
        AssertSaved(output.Reading, DateField, ValueField);
    }

    [Fact]
    public async Task Delete_RemovesTheOldLayout()
    {
        await RunAsync<IDeleteImportLayoutUseCase, bool>(async u =>
        {
            await u.Execute(new DeleteImportLayoutInput(_oldId));
            return true;
        });

        Assert.Equal([_completeId], (await ListAsync()).Items.Select(item => item.Id));
    }

    [Fact]
    public async Task Update_WithoutTheDescriptionField_IsRefusedAndChangesNothing()
    {
        var before = await GetAsync(_oldId);

        var exception = await Assert.ThrowsAsync<DomainException>(() => UpdateAsync(before.Reading));

        Assert.Equal(Message, exception.Message);
        var after = await GetAsync(_oldId);
        Assert.Equal((before.Name, before.UpdatedAt), (after.Name, after.UpdatedAt));
        AssertSaved(after.Reading, DateField, ValueField);
    }

    [Fact]
    public async Task Update_WithTheDescriptionField_IsAccepted()
    {
        var reading = (await GetAsync(_oldId)).Reading with { Fields = [DateField, DescriptionField, ValueField] };

        await UpdateAsync(reading);

        var saved = await GetAsync(_oldId);
        Assert.Equal("Novo", saved.Name);
        AssertSaved(saved.Reading, DateField, DescriptionField, ValueField);
    }

    [Fact]
    public async Task Preview_WithTheOldDefinition_IsRefused()
    {
        var reading = (await GetAsync(_oldId)).Reading;

        var exception = await Assert.ThrowsAsync<DomainException>(() => PreviewAsync(reading));

        Assert.Equal(Message, exception.Message);
    }
}
