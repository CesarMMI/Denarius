using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc.ModelBinding.Metadata;

namespace Denarius.WebAPI.Binding;

/// <summary>Gives every validation attribute of an input its message in Portuguese, so that a new one does not answer in English.</summary>
public class ValidationMessageProvider : IValidationMetadataProvider
{
    public void CreateValidationMetadata(ValidationMetadataProviderContext context)
    {
        ArgumentNullException.ThrowIfNull(context);

        foreach (var attribute in context.ValidationMetadata.ValidatorMetadata.OfType<ValidationAttribute>())
            if (attribute is { ErrorMessage: null, ErrorMessageResourceName: null })
                attribute.ErrorMessage = attribute is RangeAttribute ? "O parâmetro {0} deve ser de {1} a {2}." : "O parâmetro {0} é inválido.";
    }
}
