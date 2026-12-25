using Denarius.Application.Imports;
using Denarius.Application.Imports.Preview;
using Denarius.Application.Shared;
using Denarius.WebAPI.Binding;
using Denarius.WebAPI.OpenApi;
using Microsoft.AspNetCore.Mvc;

namespace Denarius.WebAPI.Controllers;

[ApiController]
[Route("api/imports")]
public class ImportsController(IPreviewImportUseCase previewUseCase) : ControllerBase
{
    /// <summary>The file has up to 5 MB; the rest is the definition and the headers of the parts.</summary>
    private const int RequestLimit = 6 * 1024 * 1024;

    /// <summary>The definition (the <c>reading</c> field) is small; 64 KB is what any field of the form may have.</summary>
    private const int FieldLimit = 64 * 1024;

    /// <summary>
    /// Reads the file with the definition sent with it and returns the lines, writing nothing. The request is a multipart: the file, the
    /// JSON of the definition in <c>reading</c> and, optionally, <c>accountId</c>. The file only exists in memory, and its name is not used.
    /// </summary>
    [HttpPost("preview")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(RequestLimit)]
    // The threshold is above the largest request: with the default (64 KB) ASP.NET moves a larger part to a temporary file in the disk.
    // ValueLengthLimit only applies to urlencoded forms: in this multipart, ReadFormOrFail is what refuses a field over 64 KB.
    [RequestFormLimits(MultipartBodyLengthLimit = RequestLimit, MemoryBufferThreshold = RequestLimit + 1, ValueLengthLimit = FieldLimit)]
    [ReadFormOrFail(FieldLimit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesProblem(StatusCodes.Status400BadRequest)]
    [ProducesProblem(StatusCodes.Status413PayloadTooLarge)]
    // The framework refuses another Content-Type without a body: without this, the document would show a ProblemDetails.
    [ProducesResponseType(StatusCodes.Status415UnsupportedMediaType)]
    [ProducesErrorResponseType(typeof(void))]
    public async Task<ActionResult<PreviewImportOutput>> Preview(
        [FromForm(Name = "reading")][ModelBinder(typeof(JsonFormFieldModelBinder))] ImportReadingInput reading,
        [FromForm] Guid? accountId)
    {
        var files = Request.Form.Files;
        if (files.Count is 0)
            throw new AppException("Envie o arquivo.");
        if (files.Count > 1)
            throw new AppException("Envie um só arquivo.");

        await using var stream = files[0].OpenReadStream();
        var output = await previewUseCase.Execute(new PreviewImportInput(stream, reading, accountId));
        return Ok(output);
    }
}
