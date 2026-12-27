# Plano: Gestão de transações

**Spec**: [spec.md](./spec.md) · **Entregue em**: `aad5ed3` (filtros e ordenação), `401eeea` (consulta no banco) · **Contrato**: [contracts/transactions-api.yaml](./contracts/transactions-api.yaml) (1.3.0)

## Conferência com as regras

- Camadas (B1): `Transaction` se autovalida no `Domain`; os casos de uso Create, Update, Delete e List ficam no `Application`, e Create e Update checam a categoria por `ICategoryRepository`. A consulta da lista fica no `Infrastructure`, atrás de `ITransactionRepository.ListAsync(TransactionListQuery)`, com os tipos da consulta no `Domain`; o `Application` não vê EF.
- Compatibilidade da API (B2): os filtros e a ordenação entraram como parâmetros de query opcionais, e a chamada sem eles segue devolvendo tudo. Levar a consulta ao banco não muda rotas, parâmetros, status nem `ProblemDetails`; o contrato foi para a 1.3.0, aditivo.
- Migrations (B3): `AddTransaction` (`Down()` com `DropTable`), `AddTransactionDateIndex` e `AddPortugueseCollation`. Esta cria a collation `pt_br_icu`; o `Down()` gerado pelo Npgsql já traz o `DROP COLLATION`, e `Up()` e `Down()` foram aplicados, revertidos e reaplicados numa base descartável.
- Segurança (II): o texto buscado vai como parâmetro (`Unaccent`/`Contains` do EF), o nome da collation é constante, nenhum parâmetro de entrada novo e nada de descrição ou busca em log (FR-021).
- Performance (III): filtros e ordenação no banco, `AsNoTracking()` e índices em `Date` e `CategoryId`; busca e tipo não ganham índice sem medição. Meta: SC-008.
- Dependência nova: nenhuma. A extensão `unaccent` veio da correção da [busca de categorias](../../bugs/busca-de-nome-diferencia-maiusculas/fix.md).

## Mudanças

- **Domínio**: `Transaction`, `ITransactionRepository`, `TransactionListQuery` (com `TransactionKind` e `TransactionSortField`). Regras em [docs/dominio/transacao.md](../../dominio/transacao.md).
- **Aplicação**: `Create`, `Update`, `Delete` e `List` em `UseCases/Transactions`. O `ListTransactionsUseCase` só traduz o input na consulta (trim, branco vira nulo, tipo, campo, direção, mês em intervalo UTC; desde 2026-12-25, em dias) e monta o output. O `GET` por id foi retirado em `085573b`.
- **Infraestrutura**: `TransactionRepository.ListAsync`; `HasCollation("pt_br_icu", ...)` no `DenariusDbContext`; migration `AddPortugueseCollation`. Tabela `Transactions` com FK `Restrict` para `Categories.Id` e índices não únicos em `Date` e `CategoryId`.
- **API**: `TransactionsController` com `GET` (lista), `POST`, `PUT /{id}` e `DELETE /{id}`; erros pelo `GlobalExceptionHandler` (convenções em [docs/api.md](../../api.md)).

## Decisões

Alternativas e medições em [research.md](./research.md).

- **Consulta no banco**: busca, mês, tipo, categoria e ordenação viram uma consulta SQL num método novo do repositório, em vez de carregar tudo e filtrar em memória.
- **Busca sem acentos**: `unaccent`, como a busca de categorias.
- **Ordem alfabética**: collation ICU pt-BR declarada em migration, para a ordem não depender do ambiente (FR-018). Pede PostgreSQL com ICU; sem ele a migration falha explicitamente.
- **Mês**: intervalo meio-aberto `[início, início do mês seguinte)`. Substituído em 2026-12-25 pelo intervalo de dias com o fim incluído (ver a alteração dessa data).
- **Índices**: os de `Date` e `CategoryId` bastam; busca e tipo ficam sem índice até haver medição (FR-019).
- **Ordem de implantação**: a migration vai antes do código novo, porque `COLLATE "pt_br_icu"` sem a collation responde `500`; reverter a migration com o código novo no ar também quebra a lista.

## Testes previstos

Escritos antes do código; os testes antigos de `ListTransactionsUseCaseTests` passaram a simular `ListAsync`, sem perder asserção.

- **Domain** (`TransactionTests`): validação de data, valor e descrição (FR-002 a FR-007).
- **Application**: Create, Update, Delete (incluindo categoria e transação inexistentes) e List, com a tradução do input em consulta e o mapeamento do output (FR-001 a FR-012).
- **Infrastructure** (`TransactionRepositoryTests`, Testcontainers): busca (acentos, caixa, `%`, `_`, `\`, nulos), mês (00:00 do dia 1 e 23:59:59,999 do último), tipo, categoria, combinação, cada campo de ordenação nas duas direções com desempates, posição das sem descrição, ordem "agua, Agua, água, Água, Banana" (FR-013 a FR-018, SC-007, SC-009). `PortugueseCollationMigrationTests`: aplicar, reverter e reaplicar.
- **WebAPI** (`TransactionsControllerTests`): binding da query, 400 para parâmetro inválido e formato da lista inalterado (FR-020, SC-010).

## Verificação

1. `dotnet test` com as quatro suítes verdes (os testes de repositório exigem Docker).
2. Com a API no ar, criar uma transação em `POST /api/transactions` (`201` e `Location`), listá-la com `GET /api/transactions` e com filtros (`description`, `dateRef`, `type`, `categoryId`, `orderBy`, `asc`), editar com `PUT` (descrição em branco vira `null`) e excluir com `DELETE`; `type=invalid` responde `400` com `ProblemDetails`.
3. SC-008: medido em 2026-10-11 com 10.000 transações, 200 no mês e 200 na categoria, e API em `Release`: 31,5 para 4,4 ms (mês, 7,2 vezes) e 32,3 para 4,3 ms (categoria, 7,5 vezes), detalhes em [research.md](./research.md#medição-de-base-e-de-depois).

## Alteração de 2026-11-16: paginação e ordenação

**Spec**: FR-018, FR-022, FR-023, SC-011 · **Contrato**: [contracts/transactions-api.yaml](./contracts/transactions-api.yaml) (3.0.0) · **Peças comuns**: [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/plan.md)

### Conferência com as regras

- Camadas (B1): `ITransactionRepository.ListAsync` recebe a `Page` e devolve um `PagedResult<Transaction>`; o caso de uso só repassa a página e converte o resultado; o controller liga o `PageQuery`.
- Compatibilidade da API (B2): **incompatível**. O corpo do `GET api/transactions` passa de array a `{ items, total }`. Exceção à B2 aprovada pelo usuário em 2026-11-13 e confirmada em 2026-11-16: sai sem versionar a rota. O contrato vai para 3.0.0, e o caminho de migração é o consumidor ler `items` e, se precisar da lista completa, percorrer as páginas. Os demais parâmetros, os status e o `ProblemDetails` não mudam.
- Migrations (B3): nenhuma.
- Segurança (II): `page`/`pageSize` validados pelo `PageQuery`; o FR-021 (nada de descrição ou busca em log) continua valendo.
- Performance (III): SC-011. A contagem roda sobre a mesma consulta da página (inclusive a junção da ordenação por nome da categoria, que não tem meta própria pelo FR-019), e a página usa `LIMIT`/`OFFSET` sobre os índices existentes (`Date`, `CategoryId`, `AccountId`). Medição em T009.

### Mudanças

- **Domínio**: `ITransactionRepository.ListAsync(TransactionListQuery, Page)` → `Task<PagedResult<Transaction>>`.
- **Infraestrutura**: `TransactionRepository.ListAsync` (`TransactionRepository.cs:16`) aplica `ThenById` depois dos desempates atuais, nos dois caminhos (o normal e o da ordenação por nome da categoria, `:70`), troca o `OrderBy` privado (`:61`) pelo comum e termina em `ToPagedResultAsync`.
- **Aplicação**: `ListTransactionsInput` ganha `Page` (`PageInput`, padrão página 1 com 10); `IListTransactionsUseCase` devolve `PagedOutput<TransactionOutput>`.
- **API**: `TransactionsController.List` ganha `[FromQuery] PageQuery` e devolve `PagedOutput<TransactionOutput>`. O padrão `orderBy=date` e `asc=false` não muda.

### Decisões

- **Testes existentes da listagem** (`TransactionRepositoryTests`, `ListTransactionsUseCaseTests`, `TransactionsControllerTests`) passam a pedir uma página que cabe todos os itens e a ler `Items`, sem perder asserção, como na alteração de 2026-10-11.
- **`GetAllAsync`** continua no repositório: esta alteração não o usa, e removê-lo não faz parte dela.

### Testes previstos

| Camada | Testes |
| --- | --- |
| Infrastructure | `TransactionRepositoryTests`: empate total desfeito pelo id em cada ordenação, inclusive por nome da categoria (FR-023 e FR-007 da 005); para cada ordenação e direção, percorrer as páginas dá a lista completa (SC-001 da 005); `Total` com filtros combinados |
| Application | `ListTransactionsUseCaseTests`: a página do input chega ao repositório; sem página, vale 1 e 10; a saída traz os itens convertidos e o total |
| WebAPI | `TransactionsControllerTests`: resposta `{ items, total }`; `page` e `pageSize` repassados; sem eles, 1 e 10; `pageSize=101` → 400; `orderBy=99` → 400 (FR-006 da 005) |

### Riscos

- **Consumidores atuais quebram** ao ler a resposta como array, até se adaptarem (exceção à B2).

### Tarefas

As tarefas abaixo dependem das peças comuns da 005 (T002, T004, T006 e T009 de lá).

- [X] T001 Teste: `TransactionRepositoryTests` (desempate pelo id, páginas e total) e adaptação dos testes existentes de `ListAsync`
- [X] T002 Implementar: assinatura de `ITransactionRepository.ListAsync` e `TransactionRepository.ListAsync` com as peças comuns
- [X] T003 Teste: `ListTransactionsUseCaseTests` (página e saída paginada)
- [X] T004 Implementar: `ListTransactionsInput.Page` e `ListTransactionsUseCase`
- [X] T005 Contrato: `contracts/transactions-api.yaml` 3.0.0, com o envelope e os parâmetros por `$ref` ao contrato comum, a quebra e o caminho de migração; a descrição da 2.0.0 passa a falar só em consumidor
- [X] T006 Teste: `TransactionsControllerTests` (envelope, página, 400, `orderBy=99`) e adaptação dos existentes
- [X] T007 Implementar: `TransactionsController.List`
- [X] T008 `dotnet test` com as quatro suítes verdes e o build sem avisos novos
- [X] T009 Medir o SC-011 (10.000 transações, página de 10 sem filtros, ordem padrão, mediana de 20 requisições) e registrar aqui
- [X] T010 Atualizar os documentos vivos (obrigatória): em `docs/dominio/transacao.md`, a listagem paginada, o desempate final pelo id e a ordem alfabética remetendo à seção "Ordenação" do `docs/api.md`; no `docs/api.md`, conferir a exceção registrada em "Compatibilidade"

### Execução

- **Desempate pelo id:** o teste de empate total grava uma transação por vez, do maior id para o menor, porque com um lote o EF já as insere na ordem da chave e o teste passava sem `ThenById`. Com a mudança, a mutação sem `ThenById` faz os casos de empate falharem.
- **Testes de SQL:** `ListAsync_RunsTheFiltersAndTheOrderingInTheDatabase` e `ListAsync_JoinsTheCategoriesOnlyWhenOrderingByCategoryName` passaram a ver dois comandos, a contagem e a página. As asserções de antes valem para o comando da página, e a contagem também não leva o texto buscado.
- **T009 (SC-011):** num PostgreSQL descartável (Docker, porta 5499, sem tocar em `back/.data`), com as migrations aplicadas pelo serviço `migrate` e 50 categorias (5 sem transações), 20 contas e 10.000 transações espalhadas pelos 12 meses de 2026. API em `Release` no host. Mediana de 20 requisições, depois de 5 de aquecimento. A primeira página de 10, sem filtros e na ordem padrão, respondeu em 4,6 ms de mediana (máximo de 8,0 ms), contra 31,1 ms da lista inteira da versão anterior (`fb50e15`). A meta de 200 ms está cumprida.

## Alteração de 2026-12-18: ordenação por conta

**Spec**: cenário 12, FR-024, FR-025, SC-012, SC-013 · **Contrato**: [contracts/transactions-api.yaml](./contracts/transactions-api.yaml) (3.1.0) · **Motivo**: a tabela de transações do front ordena a coluna "Conta" pelo cabeçalho ([front 005](../../../../front/docs/features/005-paginacao/spec.md))

### Conferência com as regras

- Camadas (B1): o valor novo entra nos dois enums (`TransactionSortField` no `Domain`, `TransactionOrderField` no `Application`), o caso de uso só o traduz, e a junção com as contas fica no `TransactionRepository`. O controller não muda.
- Compatibilidade da API (B2): **aditiva**. `orderBy` passa a aceitar `accountName`. O valor entra no fim dos enums, então os valores antigos, inclusive na forma numérica, mantêm o significado, e só o número novo (`4`) deixa de responder 400 (FR-025). Ordem padrão, formato, demais parâmetros e erros não mudam. Contrato 3.1.0.
- Migrations (B3): nenhuma. A coluna `AccountId` já tem índice, e a collation `pt_br_icu` já existe.
- Segurança (II): nenhum parâmetro novo; o valor é validado pelo binding do enum, e o nome da collation é constante. O FR-021 (nada de descrição ou busca em log) continua valendo.
- Performance (III): sem meta própria (FR-024 e SC-011), como a ordem por categoria. Ordenação, contagem e página no banco, com a junção só quando a ordem é por conta (como a de categoria, `TransactionRepository.cs:80`).
- Dependência nova: nenhuma.

### Mudanças

- **Domínio**: `TransactionSortField.AccountName`, no fim (`TransactionSortField.cs`).
- **Infraestrutura**: `TransactionRepository.ListAsync` (`TransactionRepository.cs:29`; o desvio da ordem por categoria está em `:56`) desvia também a ordem por conta para uma consulta com junção. A de categoria (`ListOrderedByCategoryNameAsync`, `:80`) passa a receber o nome a ordenar, para as duas ordens compartilharem os desempates (data e criação decrescentes, depois o id).
- **Aplicação**: `TransactionOrderField.AccountName`, no fim, e o `switch` do `ListTransactionsUseCase` (`ListTransactionsUseCase.cs:26`).
- **API**: `contracts/transactions-api.yaml` 3.1.0: `accountName` no enum `TransactionOrderField` e a descrição do `orderBy` com a conta junto da categoria.

### Decisões

- **Uma consulta com junção para as duas ordens por nome**, e não um segundo método copiado: os desempates e a regra de collation ficam num lugar só, e o teste de SQL cobre as duas junções.
- **Valor no fim dos enums**: mantém os números dos valores atuais (FR-025). Os dois enums continuam com a mesma ordem.

### Testes previstos

| Camada | Testes |
| --- | --- |
| Infrastructure | `TransactionRepositoryTests`: ordem do cenário 12 nas duas direções (FR-024); nome atual da conta depois de renomeá-la; desempates nas transações da mesma conta e de contas com o mesmo nome; filtrada por uma conta, a ordem por conta é a dos desempates; junção com `"Accounts"` e `COLLATE pt_br_icu` só quando a ordem é por conta (e a de categorias continua só na ordem por categoria); `AccountName` nas theories de empate total pelo id e de páginas que somam a lista inteira (SC-012); total com filtros combinados (conta, categoria, mês, tipo e busca) na ordem por conta (SC-012). Os testes atuais de ordenação ficam como estão (SC-013) |
| Application | `ListTransactionsUseCaseTests`: `AccountName` → `TransactionSortField.AccountName`, nas duas direções |
| WebAPI | `TransactionsControllerTests`: `orderBy=accountName` (e `AccountName`) chega ao caso de uso; `orderBy=4` chega como `AccountName` e `orderBy=3` continua `CategoryName` (FR-025); `orderBy=99` continua 400. `OpenApiDocumentTests`: o `orderBy` da lista de transações oferece `accountName` |

### Riscos

- **Front antes do back**: um front que peça `orderBy=accountName` a um back sem esta alteração recebe 400. O front só passa a usar o valor depois desta entrega (princípio IV).

### Tarefas

#### Lote 1: ordenação por conta

- [X] T011 Teste: `TransactionRepositoryTests` (FR-024, SC-012, SC-013), como na tabela acima
- [X] T012 Implementar: `TransactionSortField.AccountName` e a junção em `TransactionRepository.ListAsync`
- [X] T013 Teste: `ListTransactionsUseCaseTests` (FR-024)
- [X] T014 Implementar: `TransactionOrderField.AccountName` e o `switch` do `ListTransactionsUseCase`
- [X] T015 Teste: `TransactionsControllerTests` e `OpenApiDocumentTests` (FR-025)
- [X] T016 Contrato: `contracts/transactions-api.yaml` 3.1.0 em todas as ocorrências da versão, com a adição na descrição das versões
- [X] T017 Suíte verde (`docker compose run --rm test`) e build sem avisos novos

#### Depois do lote (agente principal)

- [X] T018 Atualizar os documentos vivos (obrigatória): em `docs/dominio/transacao.md`, a ordenação por nome da conta na listagem (ordem alfabética e desempates); o `docs/api.md` não muda, porque nenhuma convenção nova entra

### Execução

- **TDD**: com o esqueleto dos dois enums no lugar (sem ele a solução não compila), os testes do repositório falharam por asserção (12 casos, e o de SQL sem `JOIN "Accounts"`) e os do caso de uso pelo `switch`; os do controller já nasceram verdes, e o vermelho do T015 foi o de OpenAPI. Os testes de empate total e de páginas usam `Enum.GetValues` e incluíram `AccountName` sozinhos.
- **Fora do previsto**: o OpenAPI gerado descrevia o `orderBy` como `integer`, sem os nomes; para o teste do T015, o `TransactionOrderField` ganhou o conversor de string com os nomes em camelCase, como o `TransactionType`. O binding da query não muda (`4` e `AccountName` continuam aceitos, testado).
- **Repositório**: `ListOrderedByCategoryNameAsync` virou `ListOrderedByNameAsync`, uma junção com uma projeção privada `Named { Id, Name }` de categorias ou de contas.
- **Suíte**: 1.200 testes (Domain 341, Application 276, Infrastructure 312, WebAPI 271), 0 falhas, build sem avisos. O `docker compose run --rm test` não monta a imagem neste ambiente de agente (o `docker build` não alcança o NuGet); a suíte rodou numa imagem equivalente com o proxy, com os mesmos volumes e variáveis do serviço `test`.

## Alteração de 2026-12-20: exclusão em massa

**Spec**: cenários 14 a 18, FR-026 a FR-031, SC-014 a SC-018 · **Contrato**: [contracts/transactions-api.yaml](./contracts/transactions-api.yaml) (3.3.0)

### Conferência com as regras

- Camadas (B1): a validação do pedido (quantidade, elementos nulos, vazios e malformados) fica num caso de uso novo no `Application`, como a do registro em lote (`CreateTransactionBatchUseCase.cs:14`); a exclusão fica no `TransactionRepository`, atrás de um método novo de `ITransactionRepository`; o controller só liga o corpo e devolve a resposta.
- Compatibilidade da API (B2): **aditiva**. Rota nova `POST api/transactions/batch/delete`; nenhuma rota, corpo, status ou erro existente muda (FR-030, SC-017). Contrato 3.3.0.
- Migrations (B3): nenhuma. A busca é pela chave primária.
- Segurança (II): os ids vão como parâmetro (`Contains` do EF vira `= ANY(@ids)`), nunca concatenados. Corpo limitado a 4 MB como os lotes (`TransactionsController.cs:47`). Nenhum log novo; o `GlobalExceptionHandler` não registra o corpo (FR-031).
- Performance (III): SC-015. Um único `DELETE ... WHERE "Id" = ANY(@ids)` (`ExecuteDeleteAsync`), sem carregar as transações, sobre o índice da chave primária. Medição em T029.
- Dependência nova: nenhuma.

### Mudanças

- **Domínio**: `ITransactionRepository.DeleteByIdsAsync(IReadOnlyCollection<Guid> ids)`, que devolve quantas linhas excluiu.
- **Infraestrutura**: `TransactionRepository.DeleteByIdsAsync` com `ExecuteDeleteAsync`.
- **Aplicação**: `DeleteTransactionBatchInput(IReadOnlyList<string?>? Ids)`, `TransactionBatchDeleteOutput(int Deleted)` e `DeleteTransactionBatchUseCase` em `UseCases/Transactions/DeleteBatch`. `TransactionBatch` (`IO/Transactions/TransactionBatch.cs:9`) ganha `IdKey(i)` (`ids[i]`) ao lado de `ItemKey`, e o limite usa o mesmo `MaxItems`.
- **API**: `POST api/transactions/batch/delete` no `TransactionsController`, com `[RequestSizeLimit(BatchBodyLimit)]`, respondendo 200 com `{ "deleted": n }`.

### Decisões

- **`POST batch/delete`, e não `DELETE api/transactions` com corpo**: corpo em `DELETE` não tem semântica definida no HTTP e alguns proxies e clientes o descartam; a rota fica junto dos lotes (`batch`, `batch/duplicates`). Status 200 com a contagem, e não 204, porque a resposta tem corpo (FR-028).
- **Corpo `{ "ids": [...] }`, erros em `ids[i]`**: o nome diz o que vem na lista; a chave segue o nome do campo, como `items[i]` no registro em lote. Os detail são "O lote deve ter de 1 a 2.000 identificadores." (lista ausente, nula, vazia ou acima de 2.000) e "O lote tem itens inválidos." com `errors` (`BatchValidationException`); por item, "O identificador é obrigatório." (nulo, em branco ou só zeros) e "O identificador é inválido." (malformado).
- **Ids como texto no corpo**: com `Guid` no DTO, o `System.Text.Json` para no primeiro id malformado e só ele seria apontado; como texto, o caso de uso aponta todos (FR-029). Vale só o formato com hífens, o mesmo que a API devolve: exatamente 36 caracteres e `Guid.TryParseExact(…, "D")`, que aceita maiúsculas e minúsculas. Outras formas (sem hífens, entre chaves, com espaços nas pontas) são malformadas; a checagem do tamanho impede que o parse apare os espaços. Corpo ausente ou `null`, elemento que não é texto nem nulo (número, objeto) ou JSON malformado continua com a validação padrão do MVC (400); `{}` sem `ids` cai no detail de 1 a 2.000.
- **Repetidos e inexistentes**: o caso de uso conta os enviados para o limite e manda ao repositório só os distintos, em ordem crescente (`Distinct().Order()`), para dois pedidos simultâneos travarem as linhas na mesma ordem e não darem deadlock; a contagem vem do próprio `DELETE`, então ids inexistentes, de outras entidades ou já excluídos não contam (FR-028).
- **Atomicidade e concorrência**: um único comando `DELETE` é atômico no PostgreSQL (FR-027). Com dois pedidos simultâneos, o segundo espera o bloqueio da linha e, com ela já excluída, não a conta, então cada transação conta em uma só resposta (SC-018). O comando não passa pelo `IUnitOfWork`, porque não há nada rastreado a salvar; conferido que a Infrastructure não tem interceptors, filtros globais nem cascata a partir de `Transactions` que o `SaveChanges` aplicaria (o `UnitOfWork` é o único `SaveChangesAsync`).
- **Efeitos (cenário 18)**: não há código próprio. Saldos, relatórios, lista e duplicadas leem a tabela, então a linha excluída some de todos como na exclusão individual; o teste confere isso pela lista e pela verificação de duplicadas.

### Testes previstos

| Camada | Testes |
| --- | --- |
| Infrastructure | `TransactionRepositoryTests`: exclui só os ids pedidos e mantém os demais; devolve a contagem real com ids inexistentes e de categoria/conta; zero sem nenhum existente; um só comando `DELETE` com os ids como parâmetro, sem `SELECT` antes; dois pedidos simultâneos com ids em comum, enviados em ordens opostas e repetidos algumas vezes, somam o total excluído sem erro (SC-018); depois da exclusão, `ListAsync` e `ListForDuplicateCheckAsync` não as trazem (cenário 18) |
| Application | `DeleteTransactionBatchUseCaseTests`: lista nula, vazia e com 2.001 itens (inclusive repetidos) → `AppException` sem chamar o repositório; 2.000 ids distintos aceitos; nulo, em branco, só zeros e malformado (sem hífens, entre chaves, com espaços nas pontas, texto qualquer) → `BatchValidationException` com todas as posições `ids[i]`; forma com hífens em maiúsculas aceita; repetidos vão uma vez ao repositório, em ordem crescente; a saída é a contagem do repositório, inclusive zero |
| WebAPI | `TransactionsControllerTests`: 200 com `{ "deleted": n }`; 400 com `errors` por `ids[i]`; 400 do MVC para corpo ausente ou `null`, número no lugar do texto e JSON malformado; `{}` responde o detail de 1 a 2.000; 413 acima de 4 MB; `DELETE /{id}`, `batch` e `batch/duplicates` inalterados (SC-017). `OpenApiDocumentTests`: a rota nova está no documento. FR-031: nenhum log novo, conferido no T028 pela saída da API depois de um pedido válido e de um inválido |

### Riscos

- **Exclusão individual concorrente**: um `DELETE /{id}` que carregou a transação antes de a exclusão em massa apagá-la recebe 500 (`DbUpdateConcurrencyException`), como já acontece hoje entre duas exclusões individuais. Com a 3.3.0 isso pode acontecer mais vezes (um `DELETE /{id}` ao mesmo tempo que uma exclusão em massa); o SC-017 compara as respostas sem concorrência. Fica fora desta alteração.
- **Sem desfazer**: a exclusão é definitiva (fora de escopo); o consumidor confirma antes de enviar.

### Tarefas

#### Lote 1: exclusão no repositório

- [X] T019 Teste: `TransactionRepositoryTests` (FR-026, FR-027, FR-028, cenário 18, SC-018), como na tabela acima
- [X] T020 Implementar: `ITransactionRepository.DeleteByIdsAsync` e `TransactionRepository.DeleteByIdsAsync` com `ExecuteDeleteAsync`
- [X] T021 Suíte verde (`docker compose run --rm test`)

#### Lote 2: caso de uso e endpoint

- [X] T022 Teste: `DeleteTransactionBatchUseCaseTests` (FR-028, FR-029, SC-016)
- [X] T023 Implementar: `DeleteTransactionBatchInput`, `TransactionBatchDeleteOutput`, `DeleteTransactionBatchUseCase` e o registro na injeção de dependência
- [X] T024 Teste: `TransactionsControllerTests` e `OpenApiDocumentTests` (FR-029, FR-030, SC-017)
- [X] T025 Implementar: `POST batch/delete` no `TransactionsController`
- [X] T026 Contrato: conferir `contracts/transactions-api.yaml` 3.3.0 (escrito no plan) contra o entregue e o OpenAPI gerado (schema, `minItems`/`maxItems`, corpo ausente), corrigindo o que divergir
- [X] T027 Suíte verde (`docker compose run --rm test`) e build sem avisos novos

#### Depois dos lotes (agente principal)

- [X] T028 Verificar à mão com a API no ar: excluir um grupo, repetir o pedido (0) e um pedido inválido (400 com `ids[i]`), conferindo que a saída da API não traz ids nem dados das transações (FR-031)
- [X] T029 Medir o SC-015 (10.000 transações, 2.000 ids existentes, inexistentes e repetidos; mediana de 5), num PostgreSQL descartável como no T009
- [X] T030 Atualizar os documentos vivos (obrigatória): em `docs/dominio/transacao.md`, a exclusão em massa na seção "Lote"; em `docs/api.md`, a rota na convenção "Lotes", o detail novo na tabela de erros e a rota nova na seção "Compatibilidade"

### Execução

- **Lotes:** o 413 acima de 4 MB é coberto pela metadata do `RequestSizeLimit` (`BatchEndpoints_LimitTheRequestBodyTo4MB`), como nos outros lotes, porque o `TestServer` não aplica o limite. No T026, o OpenAPI gerado não traz `minItems`/`maxItems`, `format: uuid` nem itens anuláveis (a quantidade e o formato são validados no caso de uso); o contrato os mantém como documentação, e a `description` de `ids` diz isso.
- **T028 (FR-031):** com a API do `docker compose up`, três transações criadas para o teste e excluídas num pedido com um id repetido e um inexistente (`{"deleted":3}`), o mesmo pedido de novo (`{"deleted":0}`), um pedido com nulo, texto, só zeros e id entre chaves (400 com `ids[1]` a `ids[4]`) e uma lista vazia (400 com o detail de 1 a 2.000). O total da lista voltou ao de antes. Na saída da API, o `DELETE` aparece com o parâmetro mascarado (`@ids='?'`), sem ids nem dados; os pedidos rejeitados não geram linha de log.
- **T029 (SC-015):** num PostgreSQL descartável (Docker, porta 5499, volume anônimo, sem tocar em `back/.data`) com a API do compose (`dotnet watch`, Debug). Antes de cada execução, 50 categorias, 20 contas e 10.000 transações recriadas e `ANALYZE`; uma execução de aquecimento e 5 medidas (`time_total` do `curl`) por caso. 2.000 ids existentes: mediana de 43,6 ms (máximo de 58,2 ms); 2.000 inexistentes: 23,0 ms (máximo de 31,1 ms); 2.000 com repetidos (200 distintos, 10 vezes cada): 13,5 ms (máximo de 15,7 ms). A meta de 1 s está cumprida.

## Alteração de 2026-12-25: descrição obrigatória e data como dia

**Spec**: cenários 4, 11 e 19 a 24, FR-001, FR-006, FR-018, FR-032 a FR-036, SC-019 a SC-022; na [006](../006-importacao-de-transacoes/spec.md), cenários 13 e 24 a 28, FR-020, FR-027, FR-030, FR-035 a FR-037, SC-009 a SC-011; na [003](../003-relatorios/spec.md), FR-024 e SC-011 · **Contratos**: [transactions-api.yaml](./contracts/transactions-api.yaml) (5.0.0), [transaction-batch-api.yaml](../006-importacao-de-transacoes/contracts/transaction-batch-api.yaml) (2.0.0), [import-api.yaml](../006-importacao-de-transacoes/contracts/import-api.yaml) (2.0.0) e [reports-api.yaml](../003-relatorios/contracts/reports-api.yaml) (2.0.0)

É uma entrega só, com uma migration. O plano e as tarefas das três features ficam aqui; os planos da 003 e da 006 apontam para esta seção.

### Conferência com as regras

- Camadas (B1): a regra da descrição fica num value object do `Domain`, a data vira `DateOnly` na entidade, e o corte da hora fica no `Application`, que recebe a entrada. As consultas continuam no `Infrastructure`.
- Compatibilidade da API (B2): **incompatível**, por exceção aprovada pelo usuário em 2026-12-25: sai sem versionar as rotas. Mudam três coisas: criar, editar ou registrar uma transação sem descrição responde 400; a data vem só com o dia nas respostas (transações, relatório do mês e leitura de um arquivo), e o dia 01/01/0001 com hora passa a contar como data ausente; e um layout de importação e a leitura de um arquivo passam a exigir o campo de descrição, com a linha sem descrição vindo inválida. O caminho de migração é o consumidor enviar sempre uma descrição, incluir o campo de descrição em cada definição de leitura e ler a data como um dia.
- Migrations (B3): uma, `RequireTransactionDescriptionAndStoreDateAsDay`, com `Up()` e `Down()` em SQL e testados com o banco em UTC e em America/Sao_Paulo. O `Down()` não recupera o que o FR-035 lista: quais descrições foram preenchidas e a hora das datas antigas. Um comentário na migration diz isso e aponta o procedimento manual: restaurar a cópia feita com `pg_dump` antes de aplicar.
- Segurança (II): nenhuma entrada nova. O SQL da migration é fixo, sem dado externo. A descrição e a data continuam fora dos logs (FR-021).
- Performance (III): SC-022 e SC-011 da 003 e da 006. Os filtros e as somas continuam no banco, com o índice de `Date`, que a conversão da coluna recria. Medição na T055.
- Dependência nova: nenhuma.

### Mudanças

- **Domínio**:
  - `Description` (`Shared/Description.cs`), no formato do `Money` (`Shared/Money.cs:9`): `sealed record` com `Value`, construtor que lança, `TryCreate` que devolve o motivo e construtor privado para a leitura do banco. Mensagens "A descrição da transação é obrigatória." e "A descrição da transação não pode ter mais que 255 caracteres.".
  - `Transaction`: `Description` do tipo novo e `Date` como `DateOnly`. Saem `ValidateDescription` e `DescriptionMaxLength`, e `ValidateDate` passa a ser privado.
  - `ImportReading`: exatamente um campo de descrição ("O layout deve ter exatamente um campo de descrição."), conferido depois dos de data e de valor. `ImportLineReader` e `ImportLine`: descrição obrigatória e data como `DateOnly`.
  - `TransactionListQuery`, `CategoryListQuery` e `AccountListQuery`: intervalos em `DateOnly`, com o fim incluído. O `Tomorrow` das contas vira `Today`.
- **Aplicação**:
  - Entradas: `Description` continua `string?` e `Date` continua `DateTimeOffset`. Uma extensão (`ToDay()`, em `Transactions/`) devolve o dia como escrito, para criar, editar, registrar e verificar lotes.
  - Saídas: `Date` como `DateOnly`, e `Description` não nula, em transações, relatório do mês, linhas lidas e duplicadas (na linha lida as duas continuam anuláveis, por causa das inválidas).
  - `YearMonth` vai de `Reports/` para `Shared/`, com um `LastDay`, porque as listas também passam a usá-lo.
  - `ImportReadingMapper.ToInput` passa a ler do `ImportLayout`, e o `ToReading()` dele sai.
- **Infraestrutura**: `ComplexProperty` para a descrição e `date` para a data em `TransactionConfiguration`; consultas sem conversão de fuso; a opção do Npgsql da decisão abaixo; a migration.
- **API**: nenhum controller muda. O OpenAPI gerado passa a dizer `date` nas saídas e continua `date-time` nas entradas.

### Decisões

- **Migration em SQL, e não o `AlterColumn` gerado.** A conversão padrão usa o fuso da sessão e, em São Paulo, leva 30/11 para 29/11 (medido em 2026-12-25). O SQL converte em UTC, na ida e na volta:
  - `Up()`: preenche com o nome da categoria as descrições nulas ou só com espaços (os mesmos 25 caracteres de `char.IsWhiteSpace`) e depois, num só `ALTER TABLE`, torna a descrição obrigatória e converte a data com `LEAST(("Date" AT TIME ZONE 'UTC')::date, DATE '9999-12-31')`. O `LEAST` cobre a data guardada como `infinity` (ver abaixo).
  - `Down()`: volta a aceitar nulo e converte com `("Date"::timestamp AT TIME ZONE 'UTC')`.
  - O EF roda a migration numa transação, então uma falha no meio não muda nada (cenário 23). `UpdatedAt` não é tocado.
- **Sem a conversão de infinito do Npgsql.** Por padrão, ele grava 31/12/9999 como `infinity`, e a soma por mês falha com "integer out of range" (medido em 2026-12-25). O `DenariusDbContext` desliga isso num construtor estático (`Npgsql.DisableDateTimeInfinityConversions`), que vale para a API, os testes e o `dotnet ef`. Descartado: um conversor na coluna, que atrapalharia as consultas por ano e mês.
- **Intervalos com o fim incluído.** Com a data como dia, "até o último dia" é a forma natural. O fim exclusivo pede o primeiro dia do mês seguinte, que não existe para dezembro de 9999: hoje a lista desse mês lança `ArgumentOutOfRangeException` e responde 500, e o cenário 20 pede que esse mês funcione. Muda em todas as consultas, para um intervalo ter um só significado.
- **`Description` anulável na entrada.** Com `string`, o MVC recusaria a ausência com uma mensagem própria, em inglês, e recusaria o lote inteiro sem apontar o item. Com `string?`, as quatro formas do cenário 24 passam pela mesma regra. Por isso o OpenAPI gerado mostra a `description` das entradas como anulável e não obrigatória, e o contrato, como obrigatória. Essa diferença é esperada, e quem vale é o contrato.
- **Layout antigo devolvido sem passar pela regra** (FR-035 da 006). Montar a saída a partir do `ImportLayout`, e não de um `ImportReading` revalidado, deixa a regra só onde ela vale: ao salvar e ao ler um arquivo. Descartado: um `ImportReading` sem validação, que abriria um caminho para usar uma definição inválida.
- **Uma migration, gerada em dois lotes.** O lote 2 a cria com a data, e o lote 4 a gera de novo, com a descrição. Até a entrega, ela só roda em bancos descartáveis (ver as regras no início das tarefas): aplicada pela metade no banco local, ela deixaria no histórico um id que o lote 4 apaga.

### Testes previstos

| Camada | Testes |
| --- | --- |
| Domain | `DescriptionTests`: espaços nas pontas, 255 e 256 caracteres, nula, vazia e cada espaço Unicode, `TryCreate` com o mesmo motivo do construtor (FR-006, cenário 24). `TransactionTests`: data ausente; edição recusada não muda nada. `DelimitedTextReadingTests`: layout sem descrição e com duas (FR-020 da 006). `ImportLineReaderTests`: cenário 24 da 006 e a ordem dos motivos (FR-027, FR-030 da 006) |
| Application | Create, Update, `CreateBatch` e `CheckBatch`: as datas do cenário 20, 01/01/0001 com hora e as quatro formas sem descrição (cenário 27 da 006). Listas de transações, categorias e contas e relatórios: o fim do mês incluído, inclusive em 9999-12. `YearMonthTests`: `LastDay` em meses de 28 a 31 dias. `ImportReadingMapperTests`: a saída a partir do layout |
| Infrastructure | `RequireTransactionDescriptionAndStoreDateAsDayMigrationTests`, com a sessão em UTC e em America/Sao_Paulo: preenchimento, dia e `UpdatedAt` mantidos, `infinity`, volta e nova aplicação, falha no meio provocada por uma view sobre a coluna (cenários 19, 22 e 23, SC-019, SC-021). `TransactionRepositoryTests`: primeiro e último dia do mês, extremos 0001-01-02 e 9999-12-31 em listas, saldos e somas, ordem no mesmo dia pela criação (cenários 11, 20 e 21). Layout antigo sem descrição, gravado por SQL: listar, consultar e excluir funcionam, e editar sem o campo é recusado (cenários 25 e 26 da 006, SC-009) |
| WebAPI | `date` só com o dia nas respostas de transações, relatório do mês e leitura; as quatro formas sem descrição dão 400 com a mesma mensagem e, no lote, sob `items[i]`; o dia devolvido é aceito de volta (FR-034). `OpenApiDocumentTests`: `date` nas saídas e `date-time` nas entradas |

Os testes atuais que usam hora na data, transação sem descrição, fim exclusivo ou layout sem descrição passam à regra nova, sem perder verificação. O teste da posição das transações sem descrição na ordenação sai, porque o caso deixa de existir (FR-018).

### Riscos

- **O banco local é migrado ao subir o ambiente.** O serviço `migrate` do `compose.yaml` aplica a migration no primeiro `docker compose up` desta branch. Antes disso, é preciso uma cópia de segurança (`pg_dump`), porque as descrições preenchidas e as horas não voltam (T060). Até lá, ninguém sobe o `migrate`, a `api` ou o `db` do compose nesta branch.
- **Código e banco andam juntos.** O código anterior não funciona com a coluna `date`. Para aplicar ou desfazer, a API fica parada: aplicar é migration e depois o código novo; desfazer é o `Down()` e depois o código anterior.
- **Consumidores quebram até se adaptarem**: sem descrição, criar e editar respondem 400, e quem espera hora na data precisa mudar (exceção à B2).
- **Fora do alcance desta alteração:** pelo código, os relatórios que pedem um mês anterior a janeiro do ano 1 (resumo, comparação acumulada e a série de meses) respondem 500 ("Fora de escopo" da spec). Já é assim, não depende da data e vai para a parte 3 da revisão no `ROADMAP.md`.

### Tarefas

Regras de todos os lotes, para nada tocar o banco local (`back/.data`), que tem dados reais:

- **Proibidos até a T060:** subir ou executar o `db`, a `api` ou o `migrate` do compose (`up`, `start`, `run`), salvo o `migrate` com `--no-deps` e um dos comandos abaixo; `dotnet ef database update` contra o banco do compose; e `dotnet ef migrations remove`, que também consulta o banco. O passo "Generate and apply the migration" da skill `scaffold-entity` não vale aqui.
- **Gerar a migration:** `docker compose run --rm --no-deps migrate dotnet ef migrations add RequireTransactionDescriptionAndStoreDateAsDay --project src/Denarius.Infrastructure --startup-project src/Denarius.WebAPI`. O mesmo prefixo, com `has-pending-model-changes`, confere o modelo.
- **Gerar de novo:** apagar os dois arquivos da migration, restaurar o snapshot com `git restore src/Denarius.Infrastructure/Migrations/DenariusDbContextModelSnapshot.cs` e repetir o comando acima.
- **Aplicar e desfazer, nos lotes:** só pelos testes, que sobem o próprio PostgreSQL.
- **Aplicar e desfazer, depois dos lotes (T051 a T055):** num container `postgres:18.0` sem volume e numa rede do Docker criada para isso, de onde o `db` do compose não é alcançável. O `dotnet ef database update` e a API rodam com `docker run` nessa rede, com a imagem do `migrate`, só o `src/` montado e `ConnectionStrings__DenariusDb` apontando para o container (conferido em 2026-12-25). No fim, o container e a rede são removidos.

#### Lote 1: intervalos com o fim incluído

Preparação, com a coluna ainda como está. Só muda o resultado de dezembro de 9999.

- [X] T031 Teste: `YearMonthTests` (`LastDay`) e os casos de uso das três listas e dos cinco relatórios, com o último dia no lugar do primeiro do mês seguinte e o caso 9999-12 (cenário 20)
- [X] T032 Teste: `TransactionRepositoryTests`, `CategoryRepositoryTests` e `AccountRepositoryTests` com o fim incluído, inclusive uma transação com hora no último dia (cenário 11)
- [X] T033 Implementar: `YearMonth` em `Shared/` com `LastDay`; intervalos em `DateOnly` nas três consultas e nos métodos do `ITransactionRepository`; `Today` no lugar de `Tomorrow`. Enquanto a coluna tem hora, o limite de todas as consultas é o último instante do dia (`TimeOnly.MaxValue`, como em `TransactionRepository.cs:17`)
- [X] T034 Suíte verde

#### Lote 2: data como dia

- [X] T035 Teste: `TransactionTests`, casos de uso de criar, editar, registrar e verificar lotes (cenário 20, FR-034, FR-036 da 006), `ImportLineReaderTests` e `PreviewImportUseCaseTests` com a data como dia
- [X] T036 Teste: `TransactionRepositoryTests` (extremos do calendário e ordem no mesmo dia; cenários 20 e 21) e o teste da migration, na parte da data (cenário 22, SC-019, SC-021)
- [X] T037 Teste: formato da data nas respostas e no OpenAPI (FR-033, FR-034, FR-024 da 003, FR-036 da 006)
- [X] T038 Implementar: `Transaction.Date`, `ImportLine.Date`, `ToDay()` e as saídas; a coluna `date`, a opção do Npgsql, as consultas sem conversão e a migration, com a data
- [X] T039 Suíte verde e modelo sem mudanças pendentes

#### Lote 3: layouts com campo de descrição

A descrição da transação ainda é opcional: uma célula em branco continua válida até o lote 4.

- [X] T040 Teste: `DelimitedTextReadingTests` e `ImportLineReaderTests` (FR-020 e FR-027 da 006, "Linha incompleta." sem a coluna da descrição)
- [X] T041 Teste: layout antigo sem descrição, gravado por SQL, com os casos de uso reais (cenários 25 e 26, FR-035 e SC-009 da 006), e as respostas 400 na API (cenário 13 da 006)
- [X] T042 Implementar: a regra em `ImportReading`, o `ImportLineReader` com o campo obrigatório, `ToInput` a partir do layout e a remoção do `ToReading()`
- [X] T043 Suíte verde

#### Lote 4: descrição obrigatória

- [X] T044 Teste: `DescriptionTests` e `TransactionTests` (FR-001, FR-006, cenário 24)
- [X] T045 Teste: criar, editar e registrar lotes sem descrição, no caso de uso e na API (cenários 4 e 24, SC-020, cenário 27 da 006); célula em branco na linha lida (cenário 24 e FR-030 da 006)
- [X] T046 Teste: a migration, na parte da descrição e na falha no meio (cenários 19 e 23, FR-032), e busca e ordenação sem o caso "sem descrição" (FR-018)
- [X] T047 Teste: em `AddAccountsMigrationTests.Up_MakesTheAccountRequiredForNewTransactions` (`:83`), informar uma descrição e conferir que o erro é o da conta. Hoje ele aceita qualquer erro e passaria pela falta de descrição. Rever os outros `INSERT` em SQL dos testes de migration
- [X] T048 Implementar: `Description`, a entidade, os casos de uso, as saídas, o `ImportLineReader` e o mapeamento; gerar de novo a migration, com as duas partes e o comentário sobre o que não volta
- [X] T049 Suíte verde, build sem avisos e modelo sem mudanças pendentes

#### Depois dos lotes (agente principal)

- [X] T050 Conferir os quatro contratos contra o OpenAPI gerado e corrigir o que divergir, menos a `description` das entradas (ver "Decisões")
- [X] T051 Comparar a API de antes e de agora com os mesmos pedidos: só mudam o formato da data, a falta de descrição e o que a spec lista (SC-011 da 003, "NÃO DEVEM mudar" do FR-036)
- [X] T052 Num banco descartável com dados fictícios no esquema anterior, aplicar, conferir os totais, desfazer e aplicar de novo, em UTC e em America/Sao_Paulo (SC-019, SC-021)
- [X] T053 Conferir que uma linha lida como válida é aceita num lote com os mesmos dados (SC-010 da 006)
- [X] T054 Conferir que o log não traz descrições nem datas (FR-021)
- [X] T055 Medir num PostgreSQL descartável, com a API em `Release`: SC-022, SC-011 da 006 e SC-002 da 003, antes e depois
- [X] T056 Atualizar as skills que citam o formato antigo (`scaffold-entity`, linha 46, e as que falarem de data ou descrição)
- [X] T057 Passar o R06, o R07 e o R08 do `ROADMAP.md` ao `CHANGELOG.md`, com as menções a eles
- [X] T058 Atualizar os documentos vivos (obrigatória): em `docs/dominio/`, `transacao.md`, `layout-de-importacao.md` e o novo `objetos-de-valor/descricao.md`; em `docs/api.md`, as datas (linha 12), o `reading` de um layout antigo (linha 16) e as exceções registradas em "Compatibilidade"
- [X] T059 Suíte completa e revisão final
- [X] T060 Na entrega, com o ok do usuário: subir só o banco (`docker compose up -d db`), fazer o `pg_dump` para fora do repositório, conferir que a cópia restaura num banco descartável, contar as transações de 01/01/0001 em UTC (o dia passa a ser o valor vazio, que a edição recusa; se houver alguma, o usuário decide) e só então aplicar a migration. Feito em 2026-12-25: nenhuma transação estava sem descrição, com hora ou em 01/01/0001; a cópia restaurou igual, e os dados do banco local são os mesmos antes e depois
