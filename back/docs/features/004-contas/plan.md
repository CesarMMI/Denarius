# Plano: Contas

**Spec**: [spec.md](./spec.md) · **Contratos**: [contracts/accounts-api.yaml](./contracts/accounts-api.yaml) (novo) e [../002-transacoes/contracts/transactions-api.yaml](../002-transacoes/contracts/transactions-api.yaml) (2.0.0)

## Conferência com as regras

- Camadas (B1): `Account` e a regra de `AccountId` obrigatório ficam no Domain; a existência da conta e o bloqueio da exclusão ficam nos casos de uso (Application); a consulta dos saldos fica no `AccountRepository` (Infrastructure); o `AccountsController` só chama os casos de uso.
- Compatibilidade da API (B2): `api/accounts` é novo (aditivo), e também são aditivos o `accountId` na resposta das transações e o filtro `accountId` na listagem. **Incompatível:** `accountId` obrigatório no `POST` e no `PUT` de `api/transactions`. **Exceção à B2 aprovada pelo usuário em 2026-11-10**: sai sem versionar a rota. O contrato de transações é republicado como 2.0.0, e o caminho de migração é o consumidor passar a enviar `accountId`. Até lá, ele recebe 400 ao criar ou editar transações.
- Migrations (B3): migration `AddAccounts`. O `Down()` remove a FK, o índice, a coluna `Transactions.AccountId` e a tabela `Accounts`; as transações ficam intactas e as contas se perdem (SC-006). É verificado por teste (T007) e por aplicação e reversão locais (T017).
- Segurança (II): nome e cor validados no Domain; o saldo não existe nos inputs, então não há como informá-lo (FR-004); só LINQ (a migration usa SQL fixo, sem entrada externa); erros pelo `GlobalExceptionHandler`. Nenhum log novo de valores.
- Performance (III): SC-005 (20 contas e 10.000 transações em até 200 ms). Os três saldos e o `CanDelete` saem de uma só consulta, com somas por subconsulta correlacionada no banco, sem carregar as transações. O índice da FK `Transactions.AccountId` atende essas somas e o filtro por conta. A medição fica em T018. Não reaproveito o padrão da listagem de categorias, que agrega em memória (`ListCategoriesUseCase.cs:11`).
- Dependência nova: nenhuma.

## Mudanças

- **Domínio**:
  - `Entities/Account.cs`: `Name` e `Color`, com a mesma validação de nome da `Category` (`Category.cs:34`) e mensagens próprias. Não há saldo armazenado.
  - `Transaction` ganha `AccountId`: obrigatório no construtor e no `Update`, com `Guid.Empty` gerando `DomainException` ("A conta da transação é obrigatória.").
  - `IAccountRepository.ListWithBalancesAsync(AccountListQuery)`, que devolve, já filtrada e ordenada, uma lista de `AccountBalances` (record em `Domain/Repositories`: `Account`, `Balance`, `MonthBalance`, `CurrentBalance`, `HasTransactions`).
  - `AccountListQuery`, no padrão de `TransactionListQuery`, com:
    - `Name`, o mês (início e fim exclusivo) e o dia seguinte a hoje;
    - `WithTransaction?` e `BalanceSign` (`All`, `Positive`, `Negative`, `Zero`);
    - `SortBy` (`AccountSortField`: `Name`, `Balance`, `MonthBalance`, `CurrentBalance`) e `Ascending`.
  - Os enums do Domain (`AccountSortField`, `BalanceSign`) e os do Application (`AccountOrderField`, `AccountBalanceSign`) ficam separados, seguindo o precedente de `TransactionSortField`/`TransactionKind` e `TransactionOrderField`/`TransactionType`: os do Application são o formato público, e os do Domain, a consulta.
  - `ITransactionRepository.ExistsByAccountIdAsync`.
  - `TransactionListQuery.AccountId`.
- **Aplicação**:
  - `IO/Accounts/`: `CreateAccountInput`, `UpdateAccountInput`, `ListAccountsInput` (`Name`, `DateRef`, `WithTransaction`, `BalanceSign`, `OrderBy`, `Ascending`; padrão nome crescente) com os enums `AccountOrderField` e `AccountBalanceSign` (em minúsculas no JSON e na query, como o `TransactionType`) e `AccountOutput` (`Id`, `CreatedAt`, `UpdatedAt`, `Name`, `Color`, `Balance`, `MonthBalance`, `CurrentBalance`, `CanDelete`).
  - Casos de uso `UseCases/Accounts/{Create,Update,Delete,List}`. O List mapeia `CanDelete = !HasTransactions`, apara o `Name` e calcula o mês (padrão: o mês atual) e o "hoje" pelo `TimeProvider`, no fuso de São Paulo. Para isso, `TimeProviderExtensions` sai de `UseCases/Reports/` para `UseCases/`.
  - Os inputs de criação e edição e o `TransactionOutput` ganham `AccountId`; `ListTransactionsInput` ganha `AccountId?`.
  - `CreateTransactionUseCase` e `UpdateTransactionUseCase` respondem 404 "Conta não encontrada." quando a conta não existe.
  - Registro no `DependencyInjection.cs`.
- **Infraestrutura**:
  - `AccountConfiguration`, que espelha a `CategoryConfiguration`.
  - FK `Transactions.AccountId` com `OnDelete(Restrict)` e índice, em `TransactionConfiguration`.
  - `AccountRepository`:
    - filtro por nome com `unaccent`, como no `CategoryRepository.cs:14`;
    - somas por subconsulta com `?? 0m` (`COALESCE`), para que conta sem transações tenha saldos zero, projetadas antes de filtrar e ordenar, para que `WithTransaction`, `BalanceSign` e a ordem pelos saldos virem `WHERE` e `ORDER BY` no SQL;
    - ordem pelo campo pedido e depois, como desempate, pelo nome em `pt_br_icu` e pelo `CreatedAt`, ambos crescentes;
    - consultas `AsNoTracking`.
  - Filtro por conta em `TransactionRepository.ListAsync`.
  - Migration `AddAccounts`:
    - cria `Accounts` e adiciona `AccountId` anulável;
    - **só se houver transações** (`WHERE EXISTS (SELECT 1 FROM "Transactions")`), insere a "Conta principal" (cor `#607D8B`, `Id` por `gen_random_uuid()`, `CreatedAt` e `UpdatedAt` com `now()`) e liga a ela todas as transações;
    - torna a coluna `NOT NULL` e cria a FK e o índice. A coluna nasce anulável justamente para que a migration gerada não use `Guid.Empty` como valor padrão;
    - o `Down()` remove, nesta ordem, a FK, o índice, a coluna e a tabela.
- **API**:
  - `AccountsController`: `GET api/accounts?name=&dateRef=&withTransaction=&balanceSign=&orderBy=&asc=`, `POST` (201 com `Location`), `PUT {id}` e `DELETE {id}` (204), no padrão do `CategoriesController`.
  - `TransactionsController` passa `accountId` adiante, no corpo e na query.

## Decisões

- **Saldo calculado, não armazenado.** É a soma das transações, então a spec ("só muda pelas transações") vale por construção, e não há como o saldo divergir das transações. A alternativa, uma coluna atualizada a cada transação, exigiria manter a consistência em quatro operações e não serviria aos saldos históricos por mês.
- **Uma consulta para a listagem**, com subconsultas `Sum` por conta, nos três recortes:
  - saldo ao fim do mês: `Date <` início do mês seguinte;
  - movimento do mês: de `monthStart` (inclusive) a `monthEnd` (exclusive);
  - saldo de hoje: `Date <` amanhã.

  Mais um `Any` para o `CanDelete`. A alternativa, carregar tudo e agrupar em memória como nas categorias, contraria o princípio III.
- **Filtros e ordenações no banco**, e não em memória como nas categorias (`ListCategoriesUseCase.cs:35`): o caso de uso só monta a `AccountListQuery`.
- **Nomes dos parâmetros** seguem a listagem de categorias (`withTransaction`, `orderBy`, `asc`), e o novo `balanceSign` aceita `all`, `positive`, `negative` ou `zero`.
- **Cor da "Conta principal":** `#607D8B`, um cinza-azulado neutro; o usuário pode mudá-la depois.
- **Onde fica o contrato de transações:** a mudança no contrato de transações é publicada no próprio `transactions-api.yaml` da 002 (versão 2.0.0, citando esta feature), para não haver dois contratos do mesmo recurso. O contrato novo de contas fica em `contracts/` desta pasta.
- **Testes existentes:** as chamadas `new Transaction(...)` dos testes (cerca de 30, em 7 arquivos) ganham o argumento da conta, e os testes de repositório criam uma conta antes das transações, por causa da FK. Isso adapta os testes à assinatura nova, sem enfraquecer nenhuma verificação.
- **Mensagem de exclusão:** "Não é possível excluir uma conta que possui transações associadas.", no padrão da categoria.

## Testes previstos

| Camada | Testes |
| --- | --- |
| Domain | `AccountTests` (FR-001, FR-002, FR-003); `TransactionTests`: conta vazia recusada na criação e no `Update` (FR-010) |
| Application | `Create/Update/Delete/ListAccountsUseCaseTests` (FR-004, FR-006, FR-007, FR-008, FR-009, mês padrão e "hoje" com `FakeTimeProvider`, o input, com o `Name` aparado, vira a `AccountListQuery` certa); `Create/UpdateTransactionUseCaseTests`: conta inexistente → `NotFoundException` e mover de conta (FR-010, FR-011); `ListTransactionsUseCaseTests`: repassa `AccountId` |
| Infrastructure | `AccountRepositoryTests`: os três saldos, inclusive transação futura no mês e mês passado (FR-005, cenários 5 e 6), busca sem acento e sem diferenciar maiúsculas (FR-016), conta sem transações com saldos zero, no filtro `Zero` e na ordenação, filtros por uso e pelo sinal do saldo combinados (FR-017, FR-018, FR-020), cada ordenação nos dois sentidos com o desempate (FR-019), `HasTransactions`; `TransactionRepositoryTests`: filtro por conta, inclusive conta inexistente (FR-013), e `ExistsByAccountIdAsync` com e sem transações (FR-008, SC-004); `AddAccountsMigrationTests`: banco com transações → todas na "Conta principal" e soma preservada; sem transações → nenhuma conta; a "Conta principal" tem `Id`, nome, cor e datas válidos; `Down()` mantém as transações e `Up()` volta a funcionar depois dele (FR-014, SC-003, SC-006) |
| WebAPI | `AccountsControllerTests`: rotas, binding de todos os parâmetros da query (inclusive `balanceSign` e `orderBy` em minúsculas e valor inválido → 400), 201 com `Location`, 400, 404, e saldo enviado no corpo ignorado (cenário 3); `TransactionsControllerTests`: sem `accountId` → 400, `accountId` na resposta e na query |

## Riscos

- **Consumidores atuais quebrados até se adaptarem** (exceção à B2): quem não envia `accountId` recebe 400 até passar a enviá-lo.
- **Rollback perde as contas:** o `Down()` mantém as transações, mas descarta as contas e a ligação a elas. Está documentado no contrato e no próprio `Down()`.
- **Escala:** são três subconsultas por conta, e a ordem por saldo não usa índice (é sobre valores calculados, numa lista de poucas contas). Se o T018 mostrar que a meta não é cumprida, o primeiro passo é um índice composto `(AccountId, Date)`; depois, um único `GROUP BY` por conta com somas condicionais.
- **Corrida na exclusão:** uma transação criada entre o `ExistsByAccountIdAsync` e o `Delete` cai na FK `Restrict` e responde 500 genérico, sem perder dados. É o mesmo limite aceito para as categorias. Com o índice, o custo cresce com as transações de cada conta, e não com o total. 

## Tarefas

- [X] T001 [P] Teste: `AccountTests` (Domain)
- [X] T002 Implementar: `Account`, `IAccountRepository`
- [X] T003 [P] Teste: `TransactionTests` com conta obrigatória; adaptar as chamadas `new Transaction(...)` dos testes existentes, inclusive os de relatórios (`ListMonthlyTransactionsUseCaseTests`, `ReportsControllerTests`)
- [X] T004 Implementar: `Transaction.AccountId`, `TransactionListQuery.AccountId`, `ITransactionRepository.ExistsByAccountIdAsync`
- [X] T005 Teste: `AccountRepositoryTests` e filtro por conta e `ExistsByAccountIdAsync` em `TransactionRepositoryTests`; seed de conta nos testes de repositório existentes
- [X] T006 Implementar: `AccountConfiguration`, FK e índice em `TransactionConfiguration`, `AccountRepository`, filtro em `TransactionRepository`
- [X] T007 Teste: `AddAccountsMigrationTests` (com e sem transações, `Down()`)
- [X] T008 Implementar: migration `AddAccounts` (gerada e completada com a criação condicional da "Conta principal") e o registro no DI do `Infrastructure`
- [X] T009 [P] Teste: casos de uso de contas (Create, Update, Delete, List)
- [X] T010 Implementar: `IO/Accounts/`, casos de uso de contas, mover `TimeProviderExtensions`, DI
- [X] T011 [P] Teste: casos de uso de transações (conta inexistente, mover de conta, `AccountId` no List e no output)
- [X] T012 Implementar: `AccountId` nos IO e nos casos de uso de transações
- [X] T013 Contratos: `contracts/accounts-api.yaml` (1.0.0) e `../002-transacoes/contracts/transactions-api.yaml` (2.0.0, com a quebra e o caminho de migração), antes dos testes de controller, que os seguem
- [X] T014 Teste: `AccountsControllerTests` e `TransactionsControllerTests`
- [X] T015 Implementar: `AccountsController` e os ajustes do `TransactionsController`
- [X] T016 `dotnet test` com as quatro suítes verdes e o build sem avisos novos
- [X] T017 Aplicar e reverter a migration localmente (`Up()` e `Down()`) num banco com transações
- [X] T018 Medir o SC-005 (20 contas e 10.000 transações, transações espalhadas por 12 meses, mediana de 20 requisições de `GET api/accounts` e de `GET api/transactions?accountId=`) e registrar o resultado aqui
- [X] T019 Atualizar os documentos vivos (obrigatória): criar `docs/dominio/conta.md`; em `docs/dominio/transacao.md`, o campo `AccountId`, o 404 da conta e a linha "Origem"; em `docs/dominio/categoria.md`, nada além de conferir; em `docs/api.md`, a rota `api/accounts`, a cor `#RRGGBB` valendo também para a conta, conta inexistente na tabela de erros, os três saldos e o mês padrão nas regras, e a exceção à B2 em "Compatibilidade"

## Execução

- **Ordem:** T011 e T012 rodaram antes de T005 a T008, porque a Application deixou de compilar com a assinatura nova de `Transaction`. Os testes delas foram conferidos por mutação: sem a verificação da conta, `Execute_AccountNotFound_*` (Create e Update) e `Execute_WithAccountId_AsksForThatAccount` falham.
- **Parâmetro de direção:** `asc`, como nas listagens existentes, e não `ascending`.
- **Teste de rotas:** `RoutingExtensionsTests.UseCamelCaseRoutes_ControllerRoutes_AreCamelCase` lista todas as rotas da API e ganhou `api/accounts` e `api/accounts/{id}`.
- **T016:** 430 testes verdes (Domain 64, Application 173, Infrastructure 106, WebAPI 87). O único aviso de build, CS8765 em `ValueObject.cs:18`, já existia antes desta feature.
- **T017:** feito num PostgreSQL descartável, para não tocar em `back/.data`. Com 500 transações no estado anterior:
  - o `Up()` pôs todas na "Conta principal" (`#607D8B`), com a soma preservada;
  - o `Down()` devolveu as transações idênticas (mesmo hash de `Id`, `Value` e `Description`) e removeu a tabela `Accounts`;
  - o `Up()` funcionou de novo depois.
- **T018:** no mesmo banco descartável, com 20 contas e 10.000 transações em 12 meses (200 numa conta), pela API no container de desenvolvimento. Mediana de 20 requisições, após 5 de aquecimento:

  | Requisição | Mediana | Máximo |
  | --- | --- | --- |
  | `GET api/accounts` | 12,6 ms | 15,7 ms |
  | `GET api/accounts` com todos os filtros e a ordem por `currentBalance` | 17,0 ms | 30,9 ms |
  | `GET api/transactions?accountId=` | 7,3 ms | 27,6 ms |

  A meta de 200 ms está cumprida, e o índice composto não foi necessário. O filtro por conta usa `IX_Transactions_AccountId` (Bitmap Index Scan, 200 linhas), então não depende das transações das outras contas.

## Alteração de 2026-11-16: paginação e ordenação

**Spec**: FR-019, FR-021, FR-022, cenário 12, SC-007 · **Contrato**: [contracts/accounts-api.yaml](./contracts/accounts-api.yaml) (2.0.0) · **Peças comuns**: [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/plan.md)

### Conferência com as regras

- Camadas (B1): `IAccountRepository.ListWithBalancesAsync` recebe a `Page` e devolve um `PagedResult<AccountBalances>`; o caso de uso repassa a página; o controller liga o `PageQuery`.
- Compatibilidade da API (B2): **incompatível**. O corpo do `GET api/accounts` passa de array a `{ items, total }`. Exceção à B2 aprovada pelo usuário em 2026-11-13 e confirmada em 2026-11-16: sai sem versionar a rota. O contrato vai para 2.0.0, e o caminho de migração é o consumidor ler `items` e, se precisar da lista completa, percorrer as páginas.
- Migrations (B3): nenhuma.
- Segurança (II): `page`/`pageSize` validados pelo `PageQuery`; nenhum valor em log.
- Performance (III): SC-007. A contagem e a página rodam sobre a mesma projeção com as subconsultas de saldo. Na ordem por nome sem filtros de saldo ou de uso, só as linhas da página têm os saldos calculados; ordenando por um saldo ou filtrando por `BalanceSign` ou `WithTransaction`, o banco calcula as subconsultas de todas as contas, na contagem e na página. Medição em T029, nos dois casos.

### Mudanças

- **Domínio**: `IAccountRepository.ListWithBalancesAsync(AccountListQuery, Page)` → `Task<PagedResult<AccountBalances>>`.
- **Infraestrutura**: `AccountRepository.ListWithBalancesAsync` (`AccountRepository.cs:12`) acrescenta `ThenById(x => x.Account.Id)` depois do nome e da data de criação (`:57`), troca as direções pela extensão comum e pagina a projeção com `ToPagedResultAsync`, convertendo as linhas em `AccountBalances` com `PagedResult.Map`.
- **Aplicação**: `ListAccountsInput` ganha `Page` (`PageInput`); `IListAccountsUseCase` devolve `PagedOutput<AccountOutput>`.
- **API**: `AccountsController.List` ganha `[FromQuery] PageQuery` e devolve `PagedOutput<AccountOutput>`.

### Decisões

- **Testes existentes da listagem** (`AccountRepositoryTests`, `ListAccountsUseCaseTests`, `AccountsControllerTests`) passam a pedir uma página que cabe todos os itens e a ler `Items`, sem perder asserção.

### Testes previstos

| Camada | Testes |
| --- | --- |
| Infrastructure | `AccountRepositoryTests`: empate total desfeito pelo id (FR-019 e FR-007 da 005); os saldos de uma conta são os mesmos em qualquer página e na lista completa (FR-021, cenário 12); percorrer as páginas em cada ordenação dá a lista completa (SC-001 da 005); `Total` com os filtros de uso e de sinal do saldo |
| Application | `ListAccountsUseCaseTests`: a página chega ao repositório; sem ela, 1 e 10; saída paginada com `CanDelete` |
| WebAPI | `AccountsControllerTests`: resposta `{ items, total }`; `page` e `pageSize` repassados; `page=0` → 400; `orderBy=99` → 400 (FR-006 da 005) |

### Riscos

- **Consumidores atuais quebram** ao ler a resposta como array, até se adaptarem (exceção à B2).

### Tarefas

As tarefas abaixo dependem das peças comuns da 005 (T002, T004, T006 e T009 de lá).

- [X] T020 Teste: `AccountRepositoryTests` (desempate pelo id, saldos por página, páginas e total) e adaptação dos existentes
- [X] T021 Implementar: assinatura de `IAccountRepository.ListWithBalancesAsync` e `AccountRepository` com as peças comuns
- [X] T022 Teste: `ListAccountsUseCaseTests` (página e saída paginada)
- [X] T023 Implementar: `ListAccountsInput.Page` e `ListAccountsUseCase`
- [X] T024 Contrato: `contracts/accounts-api.yaml` 2.0.0, com o envelope e os parâmetros por `$ref` ao contrato comum, a quebra e o caminho de migração; a descrição de `orderBy` remete à ordem alfabética do contrato comum em vez de "a mesma das transações"
- [X] T025 Teste: `AccountsControllerTests` (envelope, página, 400, `orderBy=99`) e adaptação dos existentes
- [X] T026 Implementar: `AccountsController.List`
- [X] T027 `dotnet test` com as quatro suítes verdes e o build sem avisos novos
- [X] T028 Reescrever a conferência da B2 e o risco da quebra entre entregas, na seção original deste plano, para falar só em consumidor
- [X] T029 Medir o SC-007 (20 contas e 10.000 transações, página de 10, mediana de 20 requisições), na ordem por nome e na ordem por saldo com um filtro de sinal, e registrar aqui
- [X] T030 Atualizar os documentos vivos (obrigatória): em `docs/dominio/conta.md`, a listagem paginada e o desempate final pelo id, com a ordem alfabética remetendo à seção "Ordenação" do `docs/api.md`; no `docs/api.md`, conferir a exceção registrada em "Compatibilidade"

### Execução da alteração de 2026-11-16

- **Desempate pelo id:** o teste de empate total grava uma conta por vez, do maior id para o menor, porque com um lote o EF já as insere na ordem da chave e o teste passava sem `ThenById`. Com a mudança, a mutação sem `ThenById` faz os casos de empate falharem.
- **Teste de SQL:** `ListWithBalancesAsync_RunsTheBalancesFiltersAndOrderingInOneDatabaseCommand` passou a ver dois comandos, a contagem e a página. As asserções de antes valem para o comando da página, e a contagem também não leva o nome buscado.
- **T029 (SC-007):** num PostgreSQL descartável (Docker, porta 5499, sem tocar em `back/.data`), com as migrations aplicadas pelo serviço `migrate` e 50 categorias (5 sem transações), 20 contas e 10.000 transações espalhadas pelos 12 meses de 2026. API em `Release` no host. Mediana de 20 requisições, depois de 5 de aquecimento. A página de 10 respondeu em 8,0 ms de mediana (máximo de 8,9 ms) na ordem por nome e em 8,5 ms (máximo de 16,1 ms) na ordem por saldo com o filtro de saldo positivo, contra 10,5 e 9,8 ms da lista inteira da versão anterior. A meta de 200 ms está cumprida.

## Alteração de 2026-12-25: criar e editar devolvem só o que é da conta

**Spec**: FR-023, FR-024, cenário 13, SC-008 · **Contrato**: [contracts/accounts-api.yaml](./contracts/accounts-api.yaml) (3.0.0)

### Conferência com as regras

- Camadas (B1): mudam só `CreateAccountOutput` e `UpdateAccountOutput`, no `Application`. Casos de uso, controller e consultas ficam como estão.
- Compatibilidade da API (B2): **incompatível**. As respostas do `POST` e do `PUT` de `api/accounts` perdem `balance`, `monthBalance`, `currentBalance` e `canDelete`. Exceção à B2 aprovada pelo usuário em 2026-12-25: sai sem versionar a rota, e o caminho de migração é o consumidor ler esses valores na listagem.
- Performance (III): nenhuma consulta nova nem alterada.

### Mudanças

- **Aplicação**: `CreateAccountOutput` e `UpdateAccountOutput` ficam com `Id`, `CreatedAt`, `UpdatedAt`, `Name` e `Color`. `ListAccountsItemOutput` não muda.
- **API**: só o corpo dessas duas respostas e os schemas delas no OpenAPI.

### Decisões

- **Tirar os campos, e não calcular os valores certos:** calcular pediria mais uma consulta em cada edição, para um dado que a listagem já dá e que depende do mês pedido.
- **Tirar também na criação**, onde os zeros são verdadeiros: manter os campos só nela daria duas formas para a mesma conta e um valor que deixa de valer na primeira transação.
- **Um `Output` para cada caso de uso**, embora os dois fiquem iguais: é a regra do projeto, para uma mudança num não alterar o JSON do outro.
- **Verificações trocadas, e não apagadas:** `CreateAccountUseCaseTests` e `AccountsControllerTests` conferiam os zeros e o `canDelete` da criação, que deixam de existir. No lugar, o teste da API confere que o JSON não traz esses campos. Que uma conta nova tem saldo zero (FR-004) continua verificado na listagem, por `AccountRepositoryTests.ListWithBalancesAsync_AccountWithoutTransactions_HasZeroBalances`.

### Testes previstos

| Camada | Testes |
| --- | --- |
| Application | `CreateAccountUseCaseTests`: continua conferindo id, nome, cor e gravação, sem os campos que saem |
| WebAPI | `AccountsControllerTests`: o JSON da criação e o da edição têm exatamente `id`, `createdAt`, `updatedAt`, `name` e `color` (FR-023), inclusive com um saldo no corpo do pedido (cenário 3); o do item da lista continua com os quatro campos (SC-008). `OpenApiDocumentTests`: o mesmo nos schemas gerados |

### Riscos

- **Um consumidor que leia esses campos** na resposta passa a não encontrá-los (exceção à B2). Eles já não diziam a verdade depois de uma edição.

### Tarefas

- [X] T031 Teste: `AccountsControllerTests` e `OpenApiDocumentTests`, vistos falhar (FR-023, SC-008)
- [X] T032 Implementar: `CreateAccountOutput` e `UpdateAccountOutput`, com `CreateAccountUseCaseTests` adaptado: `Execute_ValidInput_PersistsAccountWithZeroBalances` passa a `Execute_ValidInput_PersistsAccountAndReturnsOutput`, como em categorias
- [X] T033 Suíte completa verde, build sem avisos e nenhuma migration pendente
- [X] T034 Atualizar os documentos vivos (obrigatória): em `docs/api.md`, a regra sobre as respostas do `POST` e do `PUT` e a exceção em "Compatibilidade". `docs/dominio/` não muda, porque o que a resposta traz não é regra da entidade

## Alteração de 2026-12-25: excluir com transações

**Spec** (aprovada pelo usuário em 2026-12-25, como este plano): cenários 7 e 14 a 20, FR-007, FR-008, FR-025 a FR-032, SC-004, SC-009 a SC-012; na [001](../001-categorias/spec.md), cenários 4 e 13 a 19, FR-009, FR-021 a FR-028, SC-003, SC-009 a SC-012 · **Contratos**: [accounts-api.yaml](./contracts/accounts-api.yaml) (3.1.0) e [categories-api.yaml](../001-categorias/contracts/categories-api.yaml) (3.1.0)

É uma entrega só, sem migration. O plano e as tarefas das duas features ficam aqui; o plano da 001 aponta para esta seção.

### Conferência com as regras

- Camadas (B1): os casos de uso decidem (escolha, destino, recusa); o `Infrastructure` trava, move e apaga; o controller só lê a escolha da query.
- Compatibilidade da API (B2): **aditiva**. Dois parâmetros opcionais no `DELETE` de contas e de categorias; sem eles, as mesmas respostas (FR-031).
- Migrations (B3): nenhuma. As chaves estrangeiras (`RESTRICT` nas transações, `SET NULL` nos layouts) e os índices de `AccountId` e `CategoryId` já existem.
- Segurança (II): a escolha é validada na entrada e no caso de uso. O SQL das travas é fixo, com o id como parâmetro (`ExecuteSqlAsync` com interpolação). Nada novo em log (FR-032).
- Performance (III): SC-011, com um comando por operação, sem carregar as transações. Num rascunho descartável com 20.000 transações (2026-12-25, Debug), excluir 10.000 levou de 17 a 231 ms, e mover, de 157 a 227 ms.
- Dependência nova: nenhuma.

### Mudanças

O que segue vale para contas; em categorias é igual, com os nomes trocados.

- **Domínio**:
  - `IUnitOfWork.ExecuteInTransactionAsync(Func<Task> work)`: roda `work` numa transação do banco e a confirma no fim; uma exceção desfaz tudo.
  - `IAccountRepository.LockForDeletionAsync(Guid id, Guid? destinationId)`: até o fim da transação, ninguém usa nem exclui a conta, e ninguém exclui o destino.
  - `ITransactionRepository`: `DeleteByAccountIdAsync(id)` e `MoveToAccountAsync(id, destinationId)`.
- **Aplicação**: `DeleteAccountInput` ganha `DeleteTransactions` (falso por padrão) e `MoveTransactionsTo` (`Guid?`). O `DeleteAccountUseCase` valida a escolha e, dentro da transação: trava, lê a conta (404), aplica a escolha ou recusa, exclui e salva.
- **Infraestrutura**: `UnitOfWork`, `AccountRepository`, `CategoryRepository` e `TransactionRepository`, com `ExecuteDeleteAsync` e `ExecuteUpdateAsync`.
- **API**: `DELETE api/accounts/{id}?deleteTransactions=true` ou `?moveTransactionsTo={id}`. Um atributo novo em `Binding/`, `SingleQueryValueAttribute`, recusa um parâmetro repetido ou sem valor.

| Erro (400) | Mensagem |
| --- | --- |
| As duas escolhas | "Escolha só uma opção: excluir as transações ou movê-las." |
| Destino só com zeros | "A conta de destino é obrigatória." |
| Destino igual à conta | "A conta de destino deve ser diferente da conta excluída." |
| Destino inexistente | "Conta de destino não encontrada." |
| Parâmetro repetido ou sem valor | "Informe um só valor em deleteTransactions." ou "Informe um só valor em moveTransactionsTo.", em `errors`, na chave do parâmetro |

Um valor que não dá para ler (`deleteTransactions=1`, id malformado) recebe a validação padrão do MVC, como nos outros parâmetros. A recusa sem escolha mantém a mensagem de hoje.

### Decisões

- **Escolha na query, e não no corpo.** Um corpo no `DELETE` não tem significado definido no HTTP, e há proxies e clientes que o descartam: o pedido chegaria "sem escolha". Descartado também um endpoint novo (`POST .../delete`): seriam duas formas de excluir a mesma conta.
- **Travar antes de olhar.** A conta é lida com `FOR UPDATE` e o destino com `FOR KEY SHARE`, a trava que a própria chave estrangeira usa. Quem registra uma transação na conta espera a exclusão, ou é esperado por ela; quem registra no destino não espera. As duas travas são pedidas na ordem dos ids, para dois pedidos cruzados não esperarem um pelo outro. O EF Core não oferece essas travas em LINQ, por isso o SQL.
- **Também sem escolha.** A exclusão de hoje passa pela mesma transação e pela mesma trava. Dois pedidos simultâneos passam a dar 204 e 404, em vez de 204 e 500.
- **Descartado: isolamento serializável.** Não pede SQL, mas faz uma das operações falhar e exige repeti-la no código.
- **Mover direto no banco, e não pela entidade.** Carregar 10.000 transações para trocar um campo contraria a III. O que `Transaction.Update` garante ao trocar de conta (id não vazio, `UpdatedAt` novo) fica garantido pela conferência do destino e pelo próprio comando.
- **`AppException` nas recusas da escolha.** Escolher o que fazer com as transações é da operação, e não regra da entidade. O destino inexistente não usa `NotFoundException`, porque responde 400 (FR-027).
- **Parâmetro repetido recusado num atributo.** O MVC usa em silêncio o primeiro valor de um parâmetro repetido e trata um destino sem valor como ausente (conferido em 2026-12-25), o que a spec proíbe numa operação definitiva. O atributo vale só para estes parâmetros; os das listas não mudam.
- **Dois casos de uso parecidos, sem uma base comum.** Já é assim hoje, e as mensagens e os repositórios são diferentes.

### Testes previstos

| Camada | Testes |
| --- | --- |
| Application | `DeleteAccountUseCaseTests` e `DeleteCategoryUseCaseTests`: cada escolha chama só o seu comando, antes de excluir; sem escolha, recusa ou exclui como hoje; as duas escolhas juntas e o destino vazio ou igual são recusados antes da transação do banco; o destino inexistente é recusado depois da trava e da conferência da conta (404), sem mover nem excluir, com e sem transações (FR-025 a FR-027) |
| Infrastructure | `DeleteWithTransactionsTests` (novo, em `Persistence/`), com os casos de uso reais no banco: cenários 14 a 16, 19 e 20 (13 a 15, 18 e 19 em categorias), com saldos, totais, relatórios, verificação de possíveis duplicadas, layouts, `CreatedAt` e `UpdatedAt` (FR-029, FR-030, SC-009); falha antes de confirmar não muda nada (cenário 18, SC-010); as disputas do SC-012, nas duas ordens, com os resultados da tabela abaixo |
| WebAPI | `AccountsControllerTests` e `CategoriesControllerTests`: o `Input` de cada query válida; 400 para repetido (mesmo valor, valores diferentes e outra caixa), sem valor e malformado, sem chamar o caso de uso. `OpenApiDocumentTests`: os dois parâmetros opcionais no `DELETE` das duas rotas |

Resultado de cada disputa, conforme quem chega antes. Em nenhum caso sobra transação órfã:

| Outra operação | A exclusão chega antes | A outra chega antes |
| --- | --- | --- |
| Excluir a mesma conta, com a mesma escolha ou outra | a outra: 404 | a exclusão: 404 |
| Excluir B movendo para A, contra excluir A movendo para B | a outra: 400, destino não encontrado | a exclusão: 400, destino não encontrado |
| Excluir o destino junto com as transações | as duas valem, e as movidas saem com o destino | a exclusão: 400, destino não encontrado |
| Registrar uma transação na conta, ou trocar uma para ela | a outra: 500, nada gravado | a transação segue a escolha |
| Trocar uma transação da conta para outra conta | ao excluir, a outra: 500, porque a transação já saiu; ao mover, a troca vale | a transação fica fora da exclusão |
| Excluir uma transação da conta | ao excluir, a outra: 500; ao mover, vale | as duas valem |

Para uma disputa não depender da sorte, quem chega antes fica parado sem confirmar, e o teste só segue quando `pg_stat_activity` mostra a outra operação esperando. A exclusão para num `IUnitOfWork` de teste; as outras rodam dentro de uma transação aberta pelo teste no contexto delas. Se a outra operação não precisa esperar (registrar no destino, por exemplo), o teste confere que ela termina.

Os testes atuais de exclusão continuam, com as mesmas verificações. Só a preparação muda: o `IUnitOfWork` simulado precisa executar o que recebe em `ExecuteInTransactionAsync`.

### Riscos

- **Quem perde a disputa por uma transação ou por um layout recebe 500.** Registrar, trocar ou excluir uma transação e salvar um layout conferem primeiro e gravam depois. Se a conta ou a transação sai nesse intervalo, o banco recusa a gravação, e a resposta é o erro genérico, e não o 404 que viria um instante depois. Já é assim hoje; os dados ficam certos (FR-028), e repetir o pedido dá a resposta certa. Traduzir esses erros mudaria outras rotas, o que o FR-031 descarta.
- **Duas exclusões que alcançam as mesmas transações** (uma conta e uma categoria, ou uma exclusão em massa) podem travar uma à outra. O PostgreSQL desfaz uma delas por inteiro, que responde 500 e pode ser repetida.
- **Não há volta.** Excluir as transações é definitivo (spec). O que protege é a escolha explícita e a recusa de um pedido malformado.

### Tarefas

Regras dos dois lotes: o banco local (`back/.data`) tem dados reais. Não subir nem executar o `db`, a `api` ou o `migrate` do compose. Os testes sobem o próprio PostgreSQL.

#### Lote 1: contas e as peças comuns

- [X] T035 Teste: `DeleteAccountUseCaseTests` (FR-008, FR-025 a FR-027)
- [X] T036 Teste: `DeleteWithTransactionsTests`, na parte de contas, com as possíveis duplicadas e a tabela das disputas (cenários 14 a 16, 18 a 20, FR-028 a FR-030, SC-004, SC-009, SC-010, SC-012)
- [X] T037 Teste: `AccountsControllerTests` e `OpenApiDocumentTests` (cenário 17, FR-026, FR-031)
- [X] T038 Implementar: `IUnitOfWork.ExecuteInTransactionAsync`, a trava, os dois comandos por conta, o `Input` e o caso de uso
- [X] T039 Implementar: `SingleQueryValueAttribute` e o `DELETE` do `AccountsController`
- [X] T040 Suíte verde (`docker compose run --rm test`), build sem avisos e nenhuma migration pendente

#### Lote 2: categorias

- [X] T041 Teste: `DeleteCategoryUseCaseTests` (FR-009, FR-021 a FR-023 da 001)
- [X] T042 Teste: `DeleteWithTransactionsTests`, na parte de categorias, com os relatórios de meses passados, as possíveis duplicadas e a mesma tabela (cenários 13 a 15 e 17 a 19, FR-024 a FR-026, SC-003, SC-009, SC-010, SC-012 da 001)
- [X] T043 Teste: `CategoriesControllerTests` e `OpenApiDocumentTests` (cenário 16, FR-022, FR-027 da 001)
- [X] T044 Implementar: a trava, os dois comandos por categoria, o `Input`, o caso de uso e o `DELETE` do `CategoriesController`
- [X] T045 Suíte verde e build sem avisos

#### Depois dos lotes (agente principal)

- [X] T046 Conferir os dois contratos contra o OpenAPI gerado
- [X] T047 Num PostgreSQL descartável, com a API em `Release`: comparar as respostas de antes e de agora aos mesmos pedidos sem escolha (FR-031), conferir que o log não traz ids nem dados das transações (FR-032) e medir o SC-011 nas duas rotas. Resultado: 342 respostas idênticas, nenhum dado no log, e medianas de 23 ms (excluir) e 201 ms (mover) em contas, 31 ms e 193 ms em categorias
- [X] T048 Atualizar a skill `add-use-case`: quando usar `ExecuteInTransactionAsync`
- [X] T049 No `ROADMAP.md`, deixar no R12 e no R13 só a parte que falta; no `CHANGELOG.md`, registrar a entrega
- [X] T050 Atualizar os documentos vivos (obrigatória): em `docs/api.md`, a regra da exclusão (`:64`), o erro do parâmetro repetido e a adição em "Compatibilidade"; em `docs/dominio/layout-de-importacao.md:59`, a menção à recusa. `transacao.md`, `conta.md` e `categoria.md` não mudam: a escolha é da operação, e a regra de que toda transação tem conta e categoria continua a mesma
- [X] T051 Suíte completa e revisão final
