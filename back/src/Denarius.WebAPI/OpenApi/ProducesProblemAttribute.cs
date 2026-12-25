using Microsoft.AspNetCore.Mvc;

namespace Denarius.WebAPI.OpenApi;

/// <summary>
/// An error the endpoint answers with, in the format of the API. Only documents it: who writes it is the <c>GlobalExceptionHandler</c>
/// or the validation of MVC. A 400 has the schema with <c>errors</c>, which only comes when the reasons are by parameter or by item.
/// The 500 is not declared, because it is the same everywhere.
/// </summary>
internal sealed class ProducesProblemAttribute(int statusCode) : ProducesResponseTypeAttribute(
    statusCode is StatusCodes.Status400BadRequest ? typeof(HttpValidationProblemDetails) : typeof(ProblemDetails),
    statusCode,
    "application/problem+json");
