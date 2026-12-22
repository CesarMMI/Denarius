using Denarius.Application.Exceptions;
using Denarius.Application.IO.Transactions;
using Denarius.Application.UseCases.Transactions.DeleteBatch;
using Denarius.Domain.Repositories;
using NSubstitute;

namespace Denarius.Application.Tests.UseCases.Transactions.DeleteBatch;

public class DeleteTransactionBatchUseCaseTests
{
    private const string LimitMessage = "O lote deve ter de 1 a 2.000 identificadores.";

    private readonly ITransactionRepository _repository = Substitute.For<ITransactionRepository>();
    private readonly IDeleteTransactionBatchUseCase _useCase;
    private readonly List<IReadOnlyCollection<Guid>> _asked = [];

    public DeleteTransactionBatchUseCaseTests()
    {
        _repository.DeleteByIdsAsync(Arg.Do<IReadOnlyCollection<Guid>>(_asked.Add)).Returns(0);
        _useCase = new DeleteTransactionBatchUseCase(_repository);
    }

    private static DeleteTransactionBatchInput Batch(params string?[] ids) => new(ids);

    private static string[] Ids(int count) => Enumerable.Range(1, count).Select(i => new Guid(i, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1).ToString()).ToArray();

    [Fact]
    public async Task Execute_ValidIds_PassesThemToTheRepositoryAndReturnsItsCount()
    {
        var first = Guid.NewGuid();
        var second = Guid.NewGuid();
        _repository.DeleteByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>()).Returns(1);

        var output = await _useCase.Execute(Batch(first.ToString(), second.ToString()));

        Assert.Equal(1, output.Deleted);
        await _repository.Received(1).DeleteByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>());
        Assert.Equal(new[] { first, second }.Order(), Assert.Single(_asked));
    }

    [Fact]
    public async Task Execute_RepositoryDeletesNone_ReturnsZero()
    {
        var output = await _useCase.Execute(Batch(Guid.NewGuid().ToString()));

        Assert.Equal(0, output.Deleted);
        await _repository.Received(1).DeleteByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>());
    }

    [Fact]
    public async Task Execute_RepeatedIds_SendsEachOnceInAscendingOrder()
    {
        var low = new Guid(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
        var mid = new Guid(2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
        var high = new Guid(3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);

        await _useCase.Execute(Batch(high.ToString(), low.ToString(), high.ToString(), mid.ToString(), low.ToString().ToUpperInvariant()));

        Assert.Equal([low, mid, high], Assert.Single(_asked));
    }

    [Fact]
    public async Task Execute_UppercaseHyphenatedId_IsAccepted()
    {
        var id = Guid.NewGuid();

        await _useCase.Execute(Batch(id.ToString().ToUpperInvariant()));

        Assert.Equal([id], Assert.Single(_asked));
    }

    [Fact]
    public async Task Execute_LimitIds_AreAccepted()
    {
        await _useCase.Execute(new DeleteTransactionBatchInput(Ids(TransactionBatch.MaxItems)));

        Assert.Equal(TransactionBatch.MaxItems, Assert.Single(_asked).Count);
    }

    [Fact]
    public async Task Execute_NullList_ThrowsAppExceptionAndDoesNotDelete()
    {
        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new DeleteTransactionBatchInput(null)));

        Assert.Equal(LimitMessage, exception.Message);
        Assert.IsNotType<BatchValidationException>(exception);
        await _repository.DidNotReceive().DeleteByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>());
    }

    [Fact]
    public async Task Execute_EmptyList_ThrowsAppExceptionAndDoesNotDelete()
    {
        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(Batch()));

        Assert.Equal(LimitMessage, exception.Message);
        await _repository.DidNotReceive().DeleteByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>());
    }

    [Fact]
    public async Task Execute_OverTheLimit_ThrowsAppExceptionAndDoesNotDelete()
    {
        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new DeleteTransactionBatchInput(Ids(TransactionBatch.MaxItems + 1))));

        Assert.Equal(LimitMessage, exception.Message);
        await _repository.DidNotReceive().DeleteByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>());
    }

    [Fact]
    public async Task Execute_OverTheLimitWithRepeatedIds_CountsWhatWasSentAndThrows()
    {
        var id = Guid.NewGuid().ToString();
        var ids = Enumerable.Repeat(id, TransactionBatch.MaxItems + 1).ToArray();

        var exception = await Assert.ThrowsAsync<AppException>(() => _useCase.Execute(new DeleteTransactionBatchInput(ids)));

        Assert.Equal(LimitMessage, exception.Message);
        await _repository.DidNotReceive().DeleteByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("00000000-0000-0000-0000-000000000000")]
    public async Task Execute_MissingId_ThrowsBatchValidationExceptionWithTheRequiredMessage(string? id)
    {
        var exception = await Assert.ThrowsAsync<BatchValidationException>(() => _useCase.Execute(Batch(Guid.NewGuid().ToString(), id)));

        Assert.Equal("O lote tem itens inválidos.", exception.Message);
        var error = Assert.Single(exception.Errors);
        Assert.Equal("ids[1]", error.Key);
        Assert.Equal(["O identificador é obrigatório."], error.Value);
        await _repository.DidNotReceive().DeleteByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>());
    }

    [Theory]
    [InlineData("0f8fad5bd9cb469fa16570867728950e")]
    [InlineData("{0f8fad5b-d9cb-469f-a165-70867728950e}")]
    [InlineData("(0f8fad5b-d9cb-469f-a165-70867728950e)")]
    [InlineData(" 0f8fad5b-d9cb-469f-a165-70867728950e")]
    [InlineData("0f8fad5b-d9cb-469f-a165-70867728950e ")]
    [InlineData("0f8fad5b-d9cb-469f-a165-70867728950")]
    [InlineData("0f8fad5b-d9cb-469f-a165-70867728950eX")]
    [InlineData("0f8fad5b-d9cb-469f-a165-70867728950g")]
    [InlineData("não é um id")]
    public async Task Execute_MalformedId_ThrowsBatchValidationExceptionWithTheInvalidMessage(string id)
    {
        var exception = await Assert.ThrowsAsync<BatchValidationException>(() => _useCase.Execute(Batch(id)));

        var error = Assert.Single(exception.Errors);
        Assert.Equal("ids[0]", error.Key);
        Assert.Equal(["O identificador é inválido."], error.Value);
        await _repository.DidNotReceive().DeleteByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>());
    }

    [Fact]
    public async Task Execute_SeveralBadIds_ReportsEveryPositionInOrder()
    {
        var valid = Guid.NewGuid().ToString();

        var exception = await Assert.ThrowsAsync<BatchValidationException>(() => _useCase.Execute(Batch("abc", valid, null, valid, "{" + valid + "}", "")));

        Assert.Equal(["ids[0]", "ids[2]", "ids[4]", "ids[5]"], exception.Errors.Keys);
        Assert.Equal(["O identificador é inválido."], exception.Errors["ids[0]"]);
        Assert.Equal(["O identificador é obrigatório."], exception.Errors["ids[2]"]);
        Assert.Equal(["O identificador é inválido."], exception.Errors["ids[4]"]);
        Assert.Equal(["O identificador é obrigatório."], exception.Errors["ids[5]"]);
        await _repository.DidNotReceive().DeleteByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>());
    }
}
