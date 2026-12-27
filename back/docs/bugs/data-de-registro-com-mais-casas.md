# data-de-registro-com-mais-casas

Item R53 do `ROADMAP.md`.

## Sintoma

Reproduzido em 2026-12-27 em `bb0df2c`, por HTTP, com um banco descartável e dados fictícios:
- **Esperado:** `createdAt` e `updatedAt` são os mesmos na resposta que cria ou edita e na lista.
- **Observado:** a criação responde `16:48:29.8799611Z`, e a lista, `16:48:29.879961Z`. De 240 datas de contas, categorias, transações e layouts, 217 vieram diferentes. As outras 23 coincidiram porque a sétima casa era zero.
- Quem compara os dois valores vê uma mudança que não houve. Nada é gravado errado.

## Causa raiz

- O relógio do .NET conta de 100 em 100 nanossegundos (7 casas), e o `timestamptz` do PostgreSQL guarda microssegundos (6 casas): a gravação corta a última.
- A `Entity` guarda a data inteira (`back/src/Denarius.Domain/Shared/Entity.cs:13-14` e `:24`), e a resposta da criação e da edição sai da entidade em memória, que não volta do banco.
- O registro em lote já corta a data por conta própria (`CreateTransactionBatchUseCase.cs:21`), para separar os itens por um microssegundo.

## Correção proposta (aprovada em 2026-12-27)

1. **A `Entity` corta as duas datas em microssegundos**, ao criar e ao editar. Vale para as quatro entidades, e para uma nova sem fazer nada.
2. **O corte do lote sai**, porque a `Entity` já o faz. A ordem dos itens continua a mesma.
3. **Conferido numa cópia:** nenhuma das 240 datas difere, e os 1.948 testes atuais passam sem mudar nenhuma expectativa.
4. **Alternativas descartadas:** ler o registro de novo depois de salvar custa uma consulta por gravação; cortar só no JSON deixaria a entidade diferente do banco e dependeria de cada resposta.
5. **Contrato (B2):** compatível. O formato continua `date-time`, e nenhum contrato promete a sétima casa. O `api.md` passa a dizer a precisão, e os quatro documentos de domínio também.
6. **Dados:** os gravados já têm 6 casas. Não há migration.

## Correção aplicada

- `Entity.ToMicrosecond` corta as duas datas, ao criar e em `MarkAsUpdated`; o corte próprio do lote saiu.
- Falhavam antes: os dois testes de `EntityTests` e `RecordTimesTests.CreatedAndEditedEntities_HaveTheTimesOfTheDatabase`, que compara as quatro entidades com o que o banco devolve.

## Verificação

- Reprodução por HTTP com o código corrigido: das 240 datas, nenhuma difere da lista nem tem 7 casas.
- Suíte completa: 280 + 576 + 489 + 606, todos passando.
