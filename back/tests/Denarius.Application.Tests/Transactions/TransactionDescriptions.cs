namespace Denarius.Application.Tests.Transactions;

/// <summary>The ways a consumer may send a transaction with no description.</summary>
public static class TransactionDescriptions
{
    public const string RequiredMessage = "A descrição da transação é obrigatória.";

    public static TheoryData<string?> Missing => new(null, "", "   ", "\t\r\n\u00A0\u3000");
}
