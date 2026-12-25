using Denarius.Application.Accounts.Create;
using Denarius.Application.Accounts.Delete;
using Denarius.Application.Accounts.List;
using Denarius.Application.Accounts.Update;
using Microsoft.AspNetCore.Mvc;

namespace Denarius.WebAPI.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AccountsController(ICreateAccountUseCase createAccountUseCase, IUpdateAccountUseCase updateAccountUseCase, IDeleteAccountUseCase deleteAccountUseCase, IListAccountsUseCase listAccountsUseCase) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ListAccountsOutput>> List([FromQuery] ListAccountsInput input)
    {
        var output = await listAccountsUseCase.Execute(input);
        return Ok(output);
    }

    [HttpPost]
    public async Task<ActionResult<CreateAccountOutput>> Create([FromBody] CreateAccountInput input)
    {
        var output = await createAccountUseCase.Execute(input);
        return Created($"/api/accounts/{output.Id}", output);
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<UpdateAccountOutput>> Update(Guid id, [FromBody] UpdateAccountInput input)
    {
        var output = await updateAccountUseCase.Execute(input with { Id = id });
        return Ok(output);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await deleteAccountUseCase.Execute(new DeleteAccountInput(id));
        return NoContent();
    }
}
