using Denarius.Application.Accounts.Create;
using Denarius.Application.Accounts.Delete;
using Denarius.Application.Accounts.List;
using Denarius.Application.Accounts.Update;
using Denarius.WebAPI.Binding;
using Denarius.WebAPI.OpenApi;
using Microsoft.AspNetCore.Mvc;

namespace Denarius.WebAPI.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AccountsController(ICreateAccountUseCase createAccountUseCase, IUpdateAccountUseCase updateAccountUseCase, IDeleteAccountUseCase deleteAccountUseCase, IListAccountsUseCase listAccountsUseCase) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesProblem(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<ListAccountsOutput>> List([FromQuery] ListAccountsInput input)
    {
        var output = await listAccountsUseCase.Execute(input);
        return Ok(output);
    }

    [HttpPost]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesProblem(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CreateAccountOutput>> Create([FromBody] CreateAccountInput input)
    {
        var output = await createAccountUseCase.Execute(input);
        return Created($"/api/accounts/{output.Id}", output);
    }

    [HttpPut("{id}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesProblem(StatusCodes.Status400BadRequest)]
    [ProducesProblem(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UpdateAccountOutput>> Update(Guid id, [FromBody] UpdateAccountInput input)
    {
        var output = await updateAccountUseCase.Execute(input with { Id = id });
        return Ok(output);
    }

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesProblem(StatusCodes.Status400BadRequest)]
    [ProducesProblem(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(Guid id, [SingleQueryValue] bool deleteTransactions = false, [SingleQueryValue] Guid? moveTransactionsTo = null)
    {
        await deleteAccountUseCase.Execute(new DeleteAccountInput(id, deleteTransactions, moveTransactionsTo));
        return NoContent();
    }
}
