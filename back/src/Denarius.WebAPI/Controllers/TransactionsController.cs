using Denarius.Application.Transactions.CheckBatch;
using Denarius.Application.Transactions.Create;
using Denarius.Application.Transactions.CreateBatch;
using Denarius.Application.Transactions.Delete;
using Denarius.Application.Transactions.DeleteBatch;
using Denarius.Application.Transactions.List;
using Denarius.Application.Transactions.Update;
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
    public async Task<ActionResult<ListTransactionsOutput>> List([FromQuery] ListTransactionsInput input)
    {
        var output = await listTransactionsUseCase.Execute(input);
        return Ok(output);
    }

    [HttpPost]
    public async Task<ActionResult<CreateTransactionOutput>> Create([FromBody] CreateTransactionInput input)
    {
        var output = await createTransactionUseCase.Execute(input);
        return Created($"/api/transactions/{output.Id}", output);
    }

    /// <summary>The largest legitimate batch (2,000 items, descriptions fully escaped) is about 3.4 MB.</summary>
    private const long BatchBodyLimit = 4 * 1024 * 1024;

    [HttpPost("batch")]
    [RequestSizeLimit(BatchBodyLimit)]
    public async Task<ActionResult<CreateTransactionBatchOutput>> CreateBatch([FromBody] CreateTransactionBatchInput input)
    {
        var output = await createTransactionBatchUseCase.Execute(input);
        return StatusCode(StatusCodes.Status201Created, output);
    }

    [HttpPost("batch/duplicates")]
    [RequestSizeLimit(BatchBodyLimit)]
    public async Task<ActionResult<CheckTransactionBatchOutput>> CheckBatch([FromBody] CheckTransactionBatchInput input)
    {
        var output = await checkTransactionBatchUseCase.Execute(input);
        return Ok(output);
    }

    [HttpPost("batch/delete")]
    [RequestSizeLimit(BatchBodyLimit)]
    public async Task<ActionResult<DeleteTransactionBatchOutput>> DeleteBatch([FromBody] DeleteTransactionBatchInput input)
    {
        var output = await deleteTransactionBatchUseCase.Execute(input);
        return Ok(output);
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<UpdateTransactionOutput>> Update(Guid id, [FromBody] UpdateTransactionInput input)
    {
        var output = await updateTransactionUseCase.Execute(input with { Id = id });
        return Ok(output);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await deleteTransactionUseCase.Execute(new DeleteTransactionInput(id));
        return NoContent();
    }
}
