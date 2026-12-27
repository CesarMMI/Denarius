# erro-inesperado-sem-log

Item R48 do `ROADMAP.md`.

## Sintoma

Reproduzido em 2026-12-27 em `0931778`, por HTTP, com um banco descartável e dados fictícios:
- **Esperado:** todo 500 "Ocorreu um erro inesperado." deixa no log a exceção que o causou. A resposta esconde o motivo de propósito, então o log é o único lugar para encontrá-lo.
- **Observado:** a API não registra nenhum. Só há rastro quando o próprio EF Core registra a falha, como na violação de chave estrangeira ou com o banco fora do ar.
- **Sem nenhuma linha:** excluir ou editar uma transação no instante em que outro pedido a exclui (`DbUpdateConcurrencyException`). O mesmo vale para qualquer defeito do código que não passe pelo banco.

## Causa raiz

- Desde o .NET 10, o middleware de erros não registra uma exceção quando um `IExceptionHandler` a trata ([mudança documentada](https://learn.microsoft.com/en-us/dotnet/core/compatibility/aspnet-core/10/exception-handler-diagnostics-suppressed)).
- O `GlobalExceptionHandler` trata todas, inclusive as inesperadas (`back/src/Denarius.WebAPI/Middleware/GlobalExceptionHandler.cs:12`), e `Program.cs:19-20` não muda esse padrão. Não há outro registro de log em `back/src`.

## Correção proposta (aprovada em 2026-12-27)

1. **Registrar só o que responde 500**, com o `SuppressDiagnosticsCallback` do próprio framework, que decide pelo status da resposta. As recusas (400, 404 e 413) continuam fora do log.
2. **A configuração sai do `Program.cs`** para uma extensão em `Middleware/`, como já é com o CORS, para os testes usarem a mesma da API.
3. **Conferido numa cópia**, com 12 situações na API de hoje e na corrigida: as cinco que respondem 500 passam a ser registradas, as seis recusas e o pedido abandonado no meio continuam sem registro, e os status são os mesmos. Os 480 testes atuais do WebAPI passam.
4. **Dados financeiros (002 FR-021):** nomes, descrições e valores enviados no teste não aparecem no log. O EF Core e o Npgsql já os escondem, e o `api.md` ganha a regra.
5. **Custo:** uma falha do banco aparece duas vezes, uma pelo EF Core e outra pela API.
6. **Alternativa descartada:** um `ILogger` no `GlobalExceptionHandler`. Registraria o mesmo, com código nosso no lugar da opção do framework.
7. **Contrato (B2):** nada muda nas respostas.

## Correção aplicada

- `AddErrorHandling` (`Middleware/ErrorHandlingExtensions.cs`) reúne a configuração e registra só o que responde 500. O `Program.cs` e os testes que montam a API o usam. Falhavam antes: os dois casos de `GlobalExceptionHandlerTests.UnexpectedException_IsLoggedOnceWithItsReason`.
- `RefusedRequest_IsNotLogged` e `ClientThatDoesNotAcceptJson_FollowsTheSameRule` prendem o que fica fora do log.

## Verificação

- Reprodução por HTTP, com a API de antes e a corrigida: os 500 passam a deixar a exceção no log, as recusas não, e os status são os mesmos. Uma recusa (400 ou 404) a um cliente que não aceita JSON, que antes era registrada, também sai do log.
- Suíte completa: 278 + 562 + 490 + 490, todos passando.
