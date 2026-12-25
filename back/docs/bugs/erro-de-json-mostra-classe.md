# erro-de-json-mostra-classe

Item R22 do `ROADMAP.md`.

## Sintoma

Reproduzido em 2026-12-25 em `f84d7b9`, por HTTP, com um banco descartável. Acontece nos 11 endpoints com corpo JSON (contas, categorias, transações, os três lotes e layouts), com um campo do tipo errado, um valor fora de um enum, um campo obrigatório ausente nos layouts ou um corpo que não é um objeto:
- **Esperado:** 400 com uma mensagem que não expõe detalhes internos (princípio II do `AGENTS.md`).
- **Observado:** 400 com o nome de uma classe do servidor. Exemplo: `POST api/accounts` com `{"name":1}` responde, em `errors["$.name"]`, "The JSON value could not be converted to Denarius.Application.Accounts.Create.CreateAccountInput. Path: $.name…".

## Causa raiz

- O ASP.NET copia para a resposta a mensagem da exceção do `System.Text.Json`, que cita o tipo de destino. É o padrão da opção `JsonOptions.AllowInputFormatterExceptionMessages`, e `back/src/Denarius.WebAPI/Program.cs:14` não a muda.
- O erro sai na ligação do corpo, antes do caso de uso, e por isso não passa pelo `GlobalExceptionHandler`.
- A leitura de um arquivo não tem o problema: `JsonFormFieldModelBinder.cs:41` já troca a mensagem por "O JSON do campo reading é inválido.".
- Nenhum teste olhava o texto desses erros, só o status.

## Correção proposta

Aprovada pelo usuário em 2026-12-25, com a mensagem do item 1.

1. **Mensagem fixa para todo corpo JSON:** "O JSON enviado é inválido.", no mesmo formato da leitura de um arquivo. Desliga a opção acima e põe o texto num só lugar da WebAPI, usado pelo `Program.cs` e pelos testes.
2. **O que não muda:** o status 400 e as chaves de `errors`, que continuam apontando o campo (`$.name`, `$.items[0].value`). Conferido numa cópia, com 33 corpos inválidos: status e chaves iguais, e nenhuma resposta com nome de tipo (antes, 27).
3. **O que se perde:** nos layouts, a mensagem atual lista os campos obrigatórios ausentes. A nova aponta só o objeto em que faltam (`$` ou `$.reading`); o OpenAPI diz quais são obrigatórios.
4. **Contrato (B2):** compatível. Os contratos prometem a "validação padrão do MVC", sem o texto. O `api.md` passa a citar a mensagem.
5. **Fora do escopo:** a chave `input` ("The input field is required."), que acompanha esses erros, e os textos em inglês dos parâmetros da consulta. Não citam classes; ficam para a parte 5 da revisão (contrato).

## Correção aplicada

- `UseFixedJsonErrors` em `back/src/Denarius.WebAPI/Binding/JsonBodyExtensions.cs`, chamado pelo `Program.cs`. O `api.md` cita a mensagem. Commit: `5eead9f`.
- Falhavam antes, em `InvalidJsonBodyTests`: `EveryEndpointWithAJsonBody_*`, que descobre sozinho os endpoints com corpo, e os oito casos de `InvalidJson_*`. `EmptyBody_*` já passava e protege a mensagem do corpo vazio.

## Verificação

- Reprodução por HTTP: nos mesmos 250 pedidos de antes, só mudou o texto dos 10 que citavam uma classe; status, chaves e OpenAPI são os mesmos.
- Suíte completa: 357 + 306 + 332 + 389, todos passando.
