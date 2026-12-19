# data-sem-utc-responde-500

## Sintoma

Reproduzido em 2026-12-19 em `3483c4b`, com `docker compose up` em `back/` (a transação criada foi apagada). Esperado: a API aceitar a data ou recusá-la com 400. Observado:
- `POST api/transactions`, `PUT api/transactions/{id}` e `POST api/transactions/batch` respondem 500 com a data sem fuso (`2026-01-01T00:00:00`), só com o dia (`2026-01-01`) e também com um fuso diferente de `Z` (`2026-01-01T00:00:00-03:00`, um `date-time` válido pelo contrato). O log mostra o erro do Npgsql com `Kind=Unspecified` e com `Kind=Local`. Com `Z`, 201.
- `POST api/transactions/batch/duplicates` responde 200 nos três casos: ele não grava, só compara o dia (`DateOnly`). Mas, com fuso, o dia é o do instante convertido, e não o escrito: `2026-01-01T00:00:00+03:00` é comparado como 31/12.

## Causa raiz

- `src/Denarius.Domain/Entities/Transaction.cs:65-71`: `ValidateDate` só recusa a data vazia e repassa o `Kind` recebido. A coluna é `timestamp with time zone` (`TransactionConfiguration.cs:18`), e o Npgsql só grava `Kind=Utc`; o erro vira 500 no `GlobalExceptionHandler`.
- O `System.Text.Json` lê a data sem fuso como `Unspecified` e a data com fuso como `Local`, já convertida para o fuso do servidor (`CreateTransactionInput.cs:6`, `UpdateTransactionInput.cs:6`, `CheckTransactionBatchInput.cs:7`). A validação dessas entradas fica na entidade (`DomainException` → 400; no lote, erro por item em `CreateTransactionBatchUseCase.cs:34-41`).
- Nenhum outro campo de data chega ao banco assim: o `dateRef` já é montado em UTC ou como `DateOnly`, os relatórios usam `YearMonth` e a leitura de arquivo só compara o dia. Observação: a leitura de arquivo devolve a data sem `Z` (`ImportPreviewOutput.cs:8`), e `api.md:12` e `dominio/transacao.md:11` dizem que a data é o dia do calendário, sem fuso.

## Correção proposta

Opções levadas ao portão; **o usuário escolheu a 2 (2026-12-19)**:
1. Sem fuso vale UTC; com fuso, converte o instante para UTC. Só `ValidateDate` muda. `T00:00:00+03:00` vira 31/12, contra a regra do domínio.
2. Vale o dia e a hora escritos, ignorando o fuso, gravados em UTC. As três entradas leem a data com o fuso (`DateTimeOffset`), sem mudar o JSON nem o OpenAPI; corrige também o dia nas duplicatas. Aditiva.
3. 400 para a data que não termina em `Z`, também nas duplicatas. Restringe o contrato: recusa `-03:00`, válido pelo `date-time`, e a data que a leitura de arquivo devolve.

## Correção aplicada

- `ValidateDate` devolve a data com `Kind=Utc`, sem mexer no dia e na hora. As três entradas recebem `DateTimeOffset`, e os casos de uso passam à entidade o dia e a hora escritos (`.DateTime`). Sem migration. Commit: pendente, a pedido do usuário.
- Falhavam antes da correção (2026-12-19): `TransactionRepositoryTests.SaveChanges_DateWithoutUtcKind_SavesTheDayAndTimeAsWritten`, que dava o mesmo erro do Npgsql, e `TransactionTests.*_DateOfAnyKind_*`. Os testes `*_DateWithOffset_*` dos casos de uso e `TransactionsControllerTests.Create_DateWithOrWithoutOffset_PassesTheDayAndTimeAsWritten` nem compilavam, porque a data ainda era `DateTime`.
- Documentos: `api.md` (convenções), `dominio/transacao.md`, `transactions-api.yaml` 3.2.0 e `transaction-batch-api.yaml` 1.1.0.

## Verificação

- Reprodução original, depois da correção: `POST` com data sem fuso, só o dia, `-03:00`, `+03:00` e `Z` responde 201, sempre com `2026-01-01T00:00:00Z`. `PUT` com `T22:00:00-03:00` grava 22:00 do mesmo dia; o lote responde 201, e a verificação com `+03:00` acha a transação do dia escrito. As transações de teste foram apagadas.
- `docker compose run --rm test`: 349 + 281 + 276 + 314, todos passando.
- O `reviewer` aprovou. O achado MEDIUM foi corrigido: os testes com datas nos extremos em `CheckTransactionBatchUseCaseTests` dependiam do fuso da máquina. O LOW foi conferido: uma data com fuso que não cabe em `DateTimeOffset` (`9999-12-31T23:59:59-03:00`) responde 400.
