using Denarius.Application.IO;
using Denarius.Application.IO.Transactions;
using Denarius.Application.UseCases.Transactions.CheckBatch;
using Denarius.Application.UseCases.Transactions.Create;
using Denarius.Application.UseCases.Transactions.CreateBatch;
using Denarius.Application.UseCases.Transactions.Delete;
using Denarius.Application.UseCases.Transactions.DeleteBatch;
using Denarius.Application.UseCases.Transactions.List;
using Denarius.Application.UseCases.Transactions.Update;
using Denarius.WebAPI.Listing;
using Microsoft.AspNetCore.Mvc;

namespace Denarius.WebAPI.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TransactionsController(
    ICreateTransactionUseCase createTransactionUseCase,
    IUpdateTransactionUseCase updateTransactionUseCase,
    IDeleteTransactionUseCase deleteTransactionUseCase,
    IListTransactionsUseCase listTransactionsUseCase,
    ICreateTransactionBatchUseCase createTransactionBatchUseCase,
    ICheckTransactionBatchUseCase checkTransactionBatchUseCase,
    IDeleteTransactionBatchUseCase deleteTransactionBatchUseCase) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedOutput<TransactionOutput>>> List(
        [FromQuery] string? description,
        [FromQuery] DateTime? dateRef,
        [FromQuery] Guid? categoryId,
        [FromQuery] Guid? accountId,
        [FromQuery] TransactionType type = TransactionType.All,
        [FromQuery] TransactionOrderField orderBy = TransactionOrderField.Date,
        [FromQuery] bool asc = false,
        [FromQuery] PageQuery? paging = null)
    {
        var page = (paging ?? new PageQuery()).ToInput();
        var output = await listTransactionsUseCase.Execute(new ListTransactionsInput(description, dateRef, type, categoryId, orderBy, asc, accountId, page));
        return Ok(output);
    }

    [HttpPost]
    public async Task<ActionResult<TransactionOutput>> Create([FromBody] CreateTransactionInput input)
    {
        var output = await createTransactionUseCase.Execute(input);
        return Created($"/api/transactions/{output.Id}", output);
    }

    /// <summary>The largest legitimate batch (2,000 items, descriptions fully escaped) is about 3.4 MB.</summary>
    private const long BatchBodyLimit = 4 * 1024 * 1024;

    [HttpPost("batch")]
    [RequestSizeLimit(BatchBodyLimit)]
    public async Task<ActionResult<TransactionBatchOutput>> CreateBatch([FromBody] CreateTransactionBatchInput input)
    {
        var output = await createTransactionBatchUseCase.Execute(input);
        return StatusCode(StatusCodes.Status201Created, output);
    }

    [HttpPost("batch/duplicates")]
    [RequestSizeLimit(BatchBodyLimit)]
    public async Task<ActionResult<TransactionBatchDuplicatesOutput>> CheckBatch([FromBody] CheckTransactionBatchInput input)
    {
        var output = await checkTransactionBatchUseCase.Execute(input);
        return Ok(output);
    }

    [HttpPost("batch/delete")]
    [RequestSizeLimit(BatchBodyLimit)]
    public async Task<ActionResult<TransactionBatchDeleteOutput>> DeleteBatch([FromBody] DeleteTransactionBatchInput input)
    {
        var output = await deleteTransactionBatchUseCase.Execute(input);
        return Ok(output);
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<TransactionOutput>> Update(Guid id, [FromBody] UpdateTransactionInput input)
    {
        var output = await updateTransactionUseCase.Execute((id, input));
        return Ok(output);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await deleteTransactionUseCase.Execute(id);
        return NoContent();
    }
}
