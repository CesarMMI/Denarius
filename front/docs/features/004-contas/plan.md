# Plano: Contas

**Spec**: [spec.md](./spec.md) · **Back**: [004-contas](../../../../back/docs/features/004-contas/plan.md), commit `d0959e4`

## Conferência com as regras

- **Organização (F1)**: há uma feature nova, `src/app/accounts/`, com `pages/`, `components/`, `services/`, `types/` e `testing/` e a rota lazy. Também muda `src/app/transactions/`. O diálogo de nome e cor, com a paleta, serve a categorias e a contas e fica em `shared/`, como pede a F1.
  **Exceção aprovada pelo usuário (2026-11-11)**: `transactions/` vai importar `AccountsService`, `Account` e `buildAccount` (só nos testes) de `accounts/`. É a mesma exceção que o usuário aprovou em 2026-10-05 para `categories/` ([002 plan](../002-transacoes/plan.md)), e ela vale até a refatoração que levar essas peças para `shared/`. Encerrada em 2026-11-29 (alteração abaixo).
- **Contrato (F2 e IV)**: o front consome `accounts-api.yaml` 1.0.0 (listar, criar, editar, excluir) e `transactions-api.yaml` 2.0.0 (`accountId` obrigatório no `POST` e no `PUT`, no `TransactionOutput` e no filtro da listagem). Nenhuma mudança no back. Os tipos `Account`, `AccountInput` e `AccountFilters` espelham os schemas, e `Transaction` ganha `accountId`.
- **Rotas (F2)**: entra a rota nova `/accounts` e o parâmetro novo `accountId` em `/transactions`. Nenhum caminho foi renomeado.
- **Banco (F3)**: o front depende da migration `AddAccounts` do back (`20261111012605`). Sem ela, a API não tem contas, e o front não funciona com o schema de antes do rollback. Isso é inevitável: o contrato 2.0.0 exige `accountId`, e o rollback do back volta também o contrato 1.x. Front e back saem juntos na mesma branch.
- **Material (F4)**: `mat-table`, chip com `MatChipColor`, diálogo, select, menu, snackbar, tooltip, spinner e o `MonthField` compartilhado. Os `.scss` copiam os das categorias.
- **Segurança (II)**: os textos são interpolados, sem `innerHTML` nem `bypassSecurityTrust*`. Os parâmetros vão por `HttpParams`, e os erros mostram o `detail` da API ou uma mensagem padrão. Nenhum saldo vai para o console.
- **Performance (III)**: filtros, ordenação e mês na API. A rota é lazy. `shallowEqual` nos signals de filtros e de ordenação evita consulta repetida (FR-008, SC-006). Na página de transações, as contas são buscadas só ao abrir e em "Recarregar" (FR-014). Os budgets do `angular.json` continuam valendo.
- **Dependência nova**: nenhuma.

## Mudanças

- **`accounts/`** (nova, no padrão de `categories/`):
  - `types/account.ts`, `types/account-filters.ts`;
  - `services/accounts.service.ts`, com `list(filters, sort)` que devolve `{ url, params }` com `name`, `dateRef`, `withTransaction`, `balanceSign`, `orderBy` e `asc`, mais `create`, `update` e `delete`;
  - `pages/accounts-page`, com filtros, ordenação, mês, `deleting`, `restoring`, "Desfazer" e snackbars;
  - `components/accounts-filters`: nome, transações e sinal do saldo;
  - `components/accounts-table`: chip, os três saldos e o link do movimento com `accountId` e `month`;
  - `testing/account-fixture.ts` e `accounts.routes.ts`.
- **App**: `app.routes.ts` ganha `accounts`, e `app.ts` ganha o item "Contas" (`account_balance_wallet`) depois de "Categorias".
- **`shared/name-color-form/`**: o diálogo de criar e editar, com nome, contador e paleta, o mesmo das categorias (R64 e R66).
- **`transactions/`**:
  - `Transaction` ganha `accountId`, e `TransactionFilters` ganha `accountId`;
  - o service envia `accountId`;
  - a página tem um `httpResource` de contas, lê `accountId` do endereço, controla "Nova transação" (desabilitado, falha, sem contas), restaura com `accountId` e passa as contas e o filtro em uso ao formulário;
  - a tabela ganha a coluna "Conta";
  - o formulário ganha o campo "Conta";
  - os filtros ganham "Conta";
  - a fixture ganha `accountId`.
- **`docs/design.md`**: o item "Contas" entra no menu, e a regra do chip passa a valer para "categoria e conta".

## Decisões

- **Um só formulário para conta e categoria**, o `shared/name-color-form`, desde 2026-12-27 (R64). A primeira decisão era um formulário próprio, porque as regras dos dois podiam divergir. Não divergiram: seis semanas depois, os dois eram iguais, fora os nomes, e a correção do diálogo (`d863a4f`) tinha sido feita duas vezes.
- **Mês da página de contas**: o filtro guarda sempre o primeiro dia de um mês, começando no atual, e o `MonthField` é usado sem `clearable`. O front sempre envia `dateRef`. Assim a tela e a API usam o mesmo mês, mesmo que o relógio do usuário e o fuso de São Paulo discordem perto da virada.
- **Link do movimento**: `month` no formato `YYYY-MM` (`DateUtils`), que é o formato que a página de transações já lê.
- **Conta inicial da transação nova**: a página passa ao formulário o `accountId` do filtro em uso. O formulário usa essa conta se ela estiver na lista e, senão, a primeira conta (que já vem em ordem de nome da API).
- **Carga da página de transações**: as linhas esperam as transações, as categorias e as contas, como hoje esperam as categorias (spec 002). Uma falha de qualquer uma mostra "Não foi possível carregar as transações.".
- **"Nova transação"**: fica desabilitado até a primeira carga das contas (FR-011). As categorias seguem as mesmas regras desde 2026-12-27 (002 FR-019).

## Testes previstos

Cada arquivo novo ou alterado tem o seu `*.spec.ts`.

- **`accounts.service.spec.ts`**: os parâmetros de cada filtro, de cada ordenação e do mês (`dateRef`); filtro vazio não é enviado; `create`, `update` e `delete`.
- **`accounts-page.spec.ts`**:
  - lista e estados (FR-002, FR-004);
  - mês atual inicial e troca de mês (FR-003);
  - criar e editar, com as mensagens;
  - excluir, desfazer e recusas (FR-004);
  - sem consulta repetida (FR-008);
  - textos como texto.
- **`accounts-table.spec.ts`**: colunas, negativo em vermelho, link com `accountId` e `month` (FR-007) e "Excluir" desabilitado com a dica.
- **`accounts-filters.spec.ts`**: os três filtros e os "Limpar …" (FR-005, FR-015).
- **`shared/name-color-form/name-color-form.spec.ts`**: nome obrigatório, contador "N/100", paleta e cor inicial, e a ausência de campo de saldo.
- **`app.spec.ts`** e **`app.routes.spec.ts`**: o item "Contas" e a rota lazy (FR-001).
- **Transações**:
  - `transactions.service.spec.ts`: `accountId` na listagem;
  - `transactions-table.spec.ts`: coluna "Conta" e conta não carregada sem rótulo (FR-009);
  - `transaction-form.spec.ts`: campo obrigatório, conta inicial pelo filtro e pela primeira, edição e envio de `accountId` (FR-010);
  - `transactions-filters.spec.ts`: "Conta" e "Limpar conta" (FR-012);
  - `transactions-page.spec.ts`: `?accountId=`, botão desabilitado até a carga, falha das contas, sem contas com "Ver contas" (FR-011), "Desfazer" com a conta (FR-013), contas buscadas uma vez (FR-014) e erro quando as contas falham.

## Riscos

- Até o merge, a `main` tem o front antigo e o back antigo, então nada quebra lá. Na `feat/contas`, o front fica quebrado até a página de transações enviar a conta.
- Os testes existentes de transações montam formulários e páginas sem contas. Eles vão precisar das contas nas fixtures e nos mocks HTTP. É adaptação ao contrato novo, sem enfraquecer nenhum teste.
- A verificação à mão precisa do banco local com a migration aplicada, o que move as transações que já existem para a "Conta principal".

## Verificação

`npx ng test --watch=false`, `npm run lint` e `npm run build` rodam pelo compose do front, sem erro nem estouro de budget. `dotnet test` no back não muda. À mão, com o compose da raiz:
- criar duas contas;
- registrar, editar, excluir e desfazer uma transação em cada conta;
- trocar o mês e conferir os três saldos;
- conferir filtros e ordenações;
- seguir o link do movimento;
- abrir `/transactions?accountId=<id>`.

Na aba Rede, abrir as contas faz uma consulta, e cada mudança faz uma (SC-006).

## Execução

- **Mês da página de contas**: o campo "Mês" fica no card de filtros, junto do nome, das transações e do sinal do saldo, como na página de transações, mas sem "Limpar mês". A pedido do usuário, ele saiu do cabeçalho, onde estava na primeira versão.
- **TDD**:
  - Em todas as tarefas, os testes foram escritos antes do código.
  - Na página de transações, a suíte rodou vermelha antes da implementação, primeiro por compilação e depois com só os tipos acrescentados.
  - Na página de contas, os arquivos de `accounts/` não existiam, e a primeira execução já foi com o código pronto. Para compensar, depois da revisão final o código foi quebrado de propósito: sem o `balanceSign` no service, sem o mês no link da tabela, com outra mensagem de exclusão, sem o mês atual inicial e sem o item do menu. 13 testes de contas e do app falharam, e o código foi restaurado.
- **Adaptação dos testes de transações**: entraram as contas nas fixtures, no mock HTTP (`expectAccounts`) e nos objetos esperados (`accountId`). Os testes de cor dos chips passaram a olhar só a coluna deles (`chipColors`), porque a tabela agora tem dois chips por linha. Nenhum teste foi removido nem enfraquecido.
- **Verificação**:
  - `ng test` passou com 462 testes em 37 arquivos.
  - `npm run lint` passou.
  - `npm run build` terminou sem aviso de budget: Initial total de 633,92 kB, chunk `accounts-page` de 15,98 kB e `transactions-page` de 44,68 kB.
  - `prettier --check` só acusa `categories/components/categories-table/categories-table.scss`, que já estava assim e não foi alterado.
  - Depois da mudança do mês para o card de filtros: 464 testes, lint e build passando.
  - Verificação à mão: o usuário conferiu as telas com o compose da raiz, que aplicou a `AddAccounts` ao banco local, e as transações dele foram para a "Conta principal". Com autorização dele, a API foi exercitada com duas contas e três transações temporárias, apagadas no fim: saldos por mês, os três filtros, a ordenação, o filtro `accountId` das transações, a troca de conta de uma transação, a recusa de excluir conta com transações e a edição. Tudo conferiu.

## Alteração de 2026-11-16: paginação

Entrega o FR-016, o FR-017 e o SC-008 da spec com as peças genéricas da [005](../005-paginacao/plan.md). Depende do contrato `accounts-api.yaml` 2.0.0 do back (`5bdaafa`). A exceção à F1 de 2026-11-11 continua a mesma.

### Mudanças

- **`AccountsService`**: `list(filters, sort, page)` acrescenta `page` e `pageSize`, e o novo `listAll()` usa a `fetchAllPages`, em ordem de nome (`orderBy=name&asc=true`).
- **`accounts-page`** e **`accounts-table`**: o mesmo que nas categorias (plano da 001): `PagedList<Account>`, `urlPaging`, `watch`, `app-list-paginator` e o cartão em que só as linhas rolam.
- **`transactions-page`**: as contas passam a vir de um `rxResource` sobre `AccountsService.listAll()`. `accountsPending` e as regras de "Nova transação" continuam iguais.

## Alteração de 2026-11-29: peças compartilhadas

Entrega o FR-018 e o SC-009 da spec. Encerra a exceção à F1 de 2026-11-11. É a mesma mudança da [001](../001-categorias/plan.md) (alteração de 2026-11-29), com as mesmas regras, decisões e riscos, aplicada às contas.

### Mudanças

- **`shared/accounts/`** (nova): `account.ts` (`Account` e `AccountInput`), `account-fixture.ts` (`buildAccount`) e `account-list.service.ts` (`AccountListService.listAll()`, com os testes dele), movidos de `accounts/`.
- **`accounts/`**: o `AccountsService` fica com `list`, `create`, `update` e `delete`, e os imports passam a vir de `shared/accounts/`.
- **`transactions/`**: a página injeta o `AccountListService`, e os componentes e specs importam `Account` e `buildAccount` de `shared/accounts/`.
- **`../002-transacoes/contracts/transactions-ui.md`**: o `listAll()` das contas com o novo dono. `docs/design.md` não muda.

## Alteração de 2026-12-18: rolagem infinita, seleção e ordenação por coluna

Entregue pelo plano da [005](../005-paginacao/plan.md#alteração-de-2026-12-18-rolagem-infinita-seleção-e-ordenação-por-coluna), que reúne as peças comuns e as adoções das três listas.

## Alteração de 2026-12-25: excluir com transações

Entregue pelo plano da [001](../001-categorias/plan.md#alteração-de-2026-12-25-excluir-com-transações), que reúne as peças comuns e as mudanças das duas páginas (o FR-020, o SC-011 e o SC-012 desta spec).

## Alteração de 2026-12-29: a spec só com o que vale hoje

Pela regra "A spec diz o que vale hoje" do `AGENTS.md`, antes de guardar o mês e os filtros no endereço. Só documentação: nenhum comportamento muda. A [spec](./spec.md) era o texto original com quatro alterações empilhadas; agora é um texto só, por assunto. As seções acima deste plano citam a spec como ela era na data deles; a última versão com as alterações é a do commit `331496b`.

O que ficou manteve o número. O que saiu, e onde está a regra de hoje:

| Saiu | Hoje |
| --- | --- |
| FR-006 (menu de ordenação) | FR-019 |
| FR-016 (paginação) | FR-019 |
| FR-018, SC-009 (peças compartilhadas) | entregues em 2026-11-29; valiam só para aquela mudança |
| SC-005, cenário 7 (exclusão bloqueada) | SC-011, cenários 15 e 16 |

Decisões:

- **Os números ficam fixos também nos cenários**, como na [001](../001-categorias/plan.md): o 15 e o 16 estão junto do 6, o outro caso da exclusão.
- **O que o FR-005, o FR-008 e o FR-015 diziam de "Exibir filtros" e do menu "Ordenar" saiu deles**: os filtros à vista e a ordenação pelo cabeçalho são o FR-019.
- **Três ajustes, sem mudar a tela**: o SC-002 não promete mais todos os saldos com um clique, porque as contas depois da 50ª chegam ao rolar; o SC-006 e o SC-010 lembram dos lotes que uma janela alta pede; e o FR-019 cita também o FR-032 da [005](../005-paginacao/spec.md), que vale para toda lista com seleção.
- **As tarefas entregues (T001 a T020) saíram deste plano**, pela regra do `AGENTS.md`; a próxima é a T021.
