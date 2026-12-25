using Denarius.Application.Shared;
using Denarius.Domain.Shared;
using Denarius.Domain.Transactions;

namespace Denarius.Application.Transactions.DeleteBatch;

internal class DeleteTransactionBatchUseCase(ITransactionRepository transactionRepository) : IDeleteTransactionBatchUseCase
{
    // The API returns ids as 8-4-4-4-12 hexadecimal digits: 36 characters.
    private const int IdLength = 36;

    public async Task<DeleteTransactionBatchOutput> Execute(DeleteTransactionBatchInput input)
    {
        var ids = input.Ids;
        if (ids is null || ids.Count is 0 or > TransactionBatch.MaxItems)
            throw new AppException($"O lote deve ter de 1 a {TransactionBatch.MaxItems.ToMessage()} identificadores.");

        var errors = new Dictionary<string, string[]>();
        var parsed = new List<Guid>(ids.Count);

        for (var i = 0; i < ids.Count; i++)
        {
            var id = ids[i];
            if (string.IsNullOrWhiteSpace(id))
            {
                errors[TransactionBatch.IdKey(i)] = ["O identificador é obrigatório."];
            }
            // The length check keeps the parser from trimming spaces at the ends; only the "D" form (with hyphens) is valid.
            else if (id.Length != IdLength || !Guid.TryParseExact(id, "D", out var guid))
            {
                errors[TransactionBatch.IdKey(i)] = ["O identificador é inválido."];
            }
            else if (guid == Guid.Empty)
            {
                errors[TransactionBatch.IdKey(i)] = ["O identificador é obrigatório."];
            }
            else
            {
                parsed.Add(guid);
            }
        }

        if (errors.Count > 0)
            throw new BatchValidationException(errors);

        // Distinct and in ascending order, so that two simultaneous requests send the same list for the same ids; the
        // single DELETE is atomic, and a deadlock, if any, is detected by PostgreSQL and rolls one of them back.
        var deleted = await transactionRepository.DeleteByIdsAsync(parsed.Distinct().Order().ToList());

        return new DeleteTransactionBatchOutput(deleted);
    }
}
