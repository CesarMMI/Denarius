using Denarius.Application.IO;
using Denarius.Application.IO.Imports;
using Denarius.Application.UseCases.Imports.Layouts.Create;
using Denarius.Application.UseCases.Imports.Layouts.Delete;
using Denarius.Application.UseCases.Imports.Layouts.Get;
using Denarius.Application.UseCases.Imports.Layouts.List;
using Denarius.Application.UseCases.Imports.Layouts.Update;
using Denarius.WebAPI.Listing;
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
    public async Task<ActionResult<PagedOutput<ImportLayoutOutput>>> List([FromQuery] PageQuery? paging = null)
    {
        var output = await listUseCase.Execute((paging ?? new PageQuery()).ToInput());
        return Ok(output);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<ImportLayoutOutput>> Get(Guid id)
    {
        var output = await getUseCase.Execute(id);
        return Ok(output);
    }

    [HttpPost]
    [RequestSizeLimit(BodyLimit)]
    public async Task<ActionResult<ImportLayoutOutput>> Create([FromBody] ImportLayoutInput input)
    {
        var output = await createUseCase.Execute(input);
        return Created($"/api/imports/layouts/{output.Id}", output);
    }

    [HttpPut("{id}")]
    [RequestSizeLimit(BodyLimit)]
    public async Task<ActionResult<ImportLayoutOutput>> Update(Guid id, [FromBody] ImportLayoutInput input)
    {
        var output = await updateUseCase.Execute((id, input));
        return Ok(output);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await deleteUseCase.Execute(id);
        return NoContent();
    }
}
