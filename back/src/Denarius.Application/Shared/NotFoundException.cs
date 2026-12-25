namespace Denarius.Application.Shared;

public class NotFoundException(string message) : AppException(message)
{
}
