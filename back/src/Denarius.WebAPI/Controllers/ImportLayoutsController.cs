using Denarius.Application.Imports.Layouts.Create;
using Denarius.Application.Imports.Layouts.Delete;
using Denarius.Application.Imports.Layouts.Get;
using Denarius.Application.Imports.Layouts.List;
using Denarius.Application.Imports.Layouts.Update;
using Microsoft.AspNetCore.Mvc;

namespace Denarius.WebAPI.Controllers;

[ApiController]
[Route("api/imports/layouts")]
public class ImportLayoutsController(
    ICreateImportLayoutUseCase createUseCase,
    IGetImportLayoutUseCase getUseCase,
    IListImportLayoutsUseCase listUseCase,
    IUpdateImportLayoutUseCase updateUseCase,
    IDeleteImportLayoutUseCase deleteUseCase) : ControllerBase
{
    /// <summary>A valid layout has at most three fields and a name of 100 characters; 64 KB is generous, against the 30 MB default.</summary>
    private const long BodyLimit = 64 * 1024;

    [HttpGet]
    public async Task<ActionResult<ListImportLayoutsOutput>> List([FromQuery] ListImportLayoutsInput input)
    {
        var output = await listUseCase.Execute(input);
        return Ok(output);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<GetImportLayoutOutput>> Get(Guid id)
    {
        var output = await getUseCase.Execute(new GetImportLayoutInput(id));
        return Ok(output);
    }

    [HttpPost]
    [RequestSizeLimit(BodyLimit)]
    public async Task<ActionResult<CreateImportLayoutOutput>> Create([FromBody] CreateImportLayoutInput input)
    {
        var output = await createUseCase.Execute(input);
        return Created($"/api/imports/layouts/{output.Id}", output);
    }

    [HttpPut("{id}")]
    [RequestSizeLimit(BodyLimit)]
    public async Task<ActionResult<UpdateImportLayoutOutput>> Update(Guid id, [FromBody] UpdateImportLayoutInput input)
    {
        var output = await updateUseCase.Execute(input with { Id = id });
        return Ok(output);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await deleteUseCase.Execute(new DeleteImportLayoutInput(id));
        return NoContent();
    }
}
