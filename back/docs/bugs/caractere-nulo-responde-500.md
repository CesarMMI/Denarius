# caractere-nulo-responde-500

Item R30 do `ROADMAP.md`.

## Sintoma

Reproduzido em 2026-12-26 em `7038ed4`, por HTTP, com um banco descartável e dados fictícios:
- **Esperado:** 400 com o motivo, como em qualquer outro texto que a API não aceita.
- **Observado:** 500 "Ocorreu um erro inesperado." quando o texto tem o caractere nulo (U+0000), em 16 de 72 pedidos:
  - criar e editar conta, categoria, layout de importação e transação, e registrar um lote (`"a\u0000b"`);
  - os filtros `description` de transações e `name` de contas e de categorias (`%00`).
- Nada é gravado, e o log não traz o texto.

## Causa raiz

- O PostgreSQL não aceita U+0000 num texto (erro 22021), e o `GlobalExceptionHandler` trata a exceção do banco como inesperada.
- `back/src/Denarius.Domain/Shared/Name.cs:10` e `Description.cs:43` conferem só se o texto está vazio e o tamanho.
- Os filtros vão ao banco só sem os espaços das pontas: `ListAccountsUseCase.cs:14`, `ListCategoriesUseCase.cs:12` e `ListTransactionsUseCase.cs:14`.

## Correção proposta (aprovada em 2026-12-26)

1. **`Name` e `Description` recusam o caractere nulo**, depois das regras que já têm: "O nome tem um caractere inválido." e "A descrição da transação tem um caractere inválido.".
2. **Os três filtros passam por uma só função** no `Application/Shared`, que tira os espaços das pontas, como hoje, e recusa o caractere nulo com uma `AppException` (400): "O texto da busca tem um caractere inválido.".
3. **Conferido numa cópia**, com os mesmos 72 pedidos: os 16 passam a 400, e os outros 56 respondem o mesmo.
4. **Contrato (B2):** compatível, porque nenhum contrato promete o 500. `nome.md`, `descricao.md`, `api.md` e os contratos ganham a regra.
5. **Alternativas descartadas:** tirar o caractere sem avisar, que muda o texto enviado; e recusar todos os caracteres de controle, que o banco aceita e que hoje não causam erro.

## Correção aplicada

- `Name` e `Description` recusam o caractere nulo, e as três listas usam `ToSearchText` (`Application/Shared/SearchText.cs`). Commit: `a0693c0`. Falhavam antes: `NameTests.Constructor_NameWithTheNullCharacter_ThrowsDomainException`, os casos novos de `DescriptionTests.RejectedDescriptions` e `Execute_With(Name|Description)WithTheNullCharacter_IsRefusedWithoutSearching`, nas três listas.

## Verificação

- Reprodução por HTTP: os 16 pedidos respondem 400 com o motivo, e os outros 56 respondem o mesmo de antes.
- Suíte completa: 441 + 434 + 495 + 485, todos passando.
