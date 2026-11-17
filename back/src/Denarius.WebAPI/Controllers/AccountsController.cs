using Denarius.Application.IO;
using Denarius.Application.IO.Accounts;
using Denarius.Application.UseCases.Accounts.Create;
using Denarius.Application.UseCases.Accounts.Delete;
using Denarius.Application.UseCases.Accounts.List;
using Denarius.Application.UseCases.Accounts.Update;
using Denarius.WebAPI.Listing;
using Microsoft.AspNetCore.Mvc;

namespace Denarius.WebAPI.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AccountsController(ICreateAccountUseCase createAccountUseCase, IUpdateAccountUseCase updateAccountUseCase, IDeleteAccountUseCase deleteAccountUseCase, IListAccountsUseCase listAccountsUseCase) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedOutput<AccountOutput>>> List(
        [FromQuery] string? name,
        [FromQuery] DateTime? dateRef,
        [FromQuery] bool? withTransaction,
        [FromQuery] AccountBalanceSign balanceSign = AccountBalanceSign.All,
        [FromQuery] AccountOrderField orderBy = AccountOrderField.Name,
        [FromQuery] bool asc = true,
        [FromQuery] PageQuery? paging = null)
    {
        var page = (paging ?? new PageQuery()).ToInput();
        var output = await listAccountsUseCase.Execute(new ListAccountsInput(name, dateRef, withTransaction, balanceSign, orderBy, asc, page));
        return Ok(output);
    }

    [HttpPost]
    public async Task<ActionResult<AccountOutput>> Create([FromBody] CreateAccountInput input)
    {
        var output = await createAccountUseCase.Execute(input);
        return Created($"/api/accounts/{output.Id}", output);
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<AccountOutput>> Update(Guid id, [FromBody] UpdateAccountInput input)
    {
        var output = await updateAccountUseCase.Execute((id, input));
        return Ok(output);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await deleteAccountUseCase.Execute(id);
        return NoContent();
    }
}
