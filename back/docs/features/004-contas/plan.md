# Plano: Contas

**Spec**: [spec.md](./spec.md) · **Contratos**: [contracts/accounts-api.yaml](./contracts/accounts-api.yaml) (novo) e [../002-transacoes/contracts/transactions-api.yaml](../002-transacoes/contracts/transactions-api.yaml) (2.0.0)

## Conferência com as regras

- Camadas (B1): `Account` e a regra de `AccountId` obrigatório ficam no Domain; a existência da conta e o bloqueio da exclusão ficam nos casos de uso (Application); a consulta dos saldos fica no `AccountRepository` (Infrastructure); o `AccountsController` só chama os casos de uso.
- Compatibilidade da API (B2): `api/accounts` é novo (aditivo), e também são aditivos o `accountId` na resposta das transações e o filtro `accountId` na listagem. **Incompatível:** `accountId` obrigatório no `POST` e no `PUT` de `api/transactions`. **Exceção à B2 aprovada pelo usuário em 2026-11-10**: sai sem versionar a rota. O contrato de transações é republicado como 2.0.0, com a quebra descrita, e o caminho de migração é a feature de contas do front, que passa a enviar `accountId`. Até ela ser entregue, o front atual recebe 400 ao criar ou editar transações.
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

- **Front quebrado entre as entregas** (exceção à B2): mitigado ao entregar a feature do front logo em seguida.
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
