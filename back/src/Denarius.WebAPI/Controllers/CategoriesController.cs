using Denarius.Application.Categories.Create;
using Denarius.Application.Categories.Delete;
using Denarius.Application.Categories.List;
using Denarius.Application.Categories.Update;
using Microsoft.AspNetCore.Mvc;

namespace Denarius.WebAPI.Controllers;

[ApiController]
[Route("api/[controller]")]
public class CategoriesController(ICreateCategoryUseCase createCategoryUseCase, IUpdateCategoryUseCase updateCategoryUseCase, IDeleteCategoryUseCase deleteCategoryUseCase, IListCategoriesUseCase listCategoriesUseCase) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ListCategoriesOutput>> List([FromQuery] ListCategoriesInput input)
    {
        var output = await listCategoriesUseCase.Execute(input);
        return Ok(output);
    }

    [HttpPost]
    public async Task<ActionResult<CreateCategoryOutput>> Create([FromBody] CreateCategoryInput input)
    {
        var output = await createCategoryUseCase.Execute(input);
        return Created($"/api/categories/{output.Id}", output);
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<UpdateCategoryOutput>> Update(Guid id, [FromBody] UpdateCategoryInput input)
    {
        var output = await updateCategoryUseCase.Execute(input with { Id = id });
        return Ok(output);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await deleteCategoryUseCase.Execute(new DeleteCategoryInput(id));
        return NoContent();
    }
}
