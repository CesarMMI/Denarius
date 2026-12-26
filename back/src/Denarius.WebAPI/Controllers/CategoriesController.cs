using Denarius.Application.Categories.Create;
using Denarius.Application.Categories.Delete;
using Denarius.Application.Categories.List;
using Denarius.Application.Categories.Update;
using Denarius.WebAPI.Binding;
using Denarius.WebAPI.OpenApi;
using Microsoft.AspNetCore.Mvc;

namespace Denarius.WebAPI.Controllers;

[ApiController]
[Route("api/[controller]")]
public class CategoriesController(ICreateCategoryUseCase createCategoryUseCase, IUpdateCategoryUseCase updateCategoryUseCase, IDeleteCategoryUseCase deleteCategoryUseCase, IListCategoriesUseCase listCategoriesUseCase) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesProblem(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<ListCategoriesOutput>> List([FromQuery] ListCategoriesInput input)
    {
        var output = await listCategoriesUseCase.Execute(input);
        return Ok(output);
    }

    [HttpPost]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesProblem(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CreateCategoryOutput>> Create([FromBody] CreateCategoryInput input)
    {
        var output = await createCategoryUseCase.Execute(input);
        return Created($"/api/categories/{output.Id}", output);
    }

    [HttpPut("{id}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesProblem(StatusCodes.Status400BadRequest)]
    [ProducesProblem(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UpdateCategoryOutput>> Update(Guid id, [FromBody] UpdateCategoryInput input)
    {
        var output = await updateCategoryUseCase.Execute(input with { Id = id });
        return Ok(output);
    }

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesProblem(StatusCodes.Status400BadRequest)]
    [ProducesProblem(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(Guid id, [SingleQueryValue] bool deleteTransactions = false, [SingleQueryValue] Guid? moveTransactionsTo = null)
    {
        await deleteCategoryUseCase.Execute(new DeleteCategoryInput(id, deleteTransactions, moveTransactionsTo));
        return NoContent();
    }
}
