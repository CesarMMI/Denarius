# Plano: Gestão de transações

**Spec**: [spec.md](./spec.md) · **Entregue em**: `e67d201` (página), `ef291ee` (testes de caracterização) · **Pesquisa**: [research.md](./research.md) · **Contrato da tela**: [contracts/transactions-ui.md](./contracts/transactions-ui.md)

## Conferência com as regras

- Organização (F1): feature `src/app/transactions/` (`pages/`, `components/`, `services/`, `types/`, `testing/`), com rota lazy. **Exceção aprovada pelo usuário (2026-10-05)**: `transactions/` importa o `CategoriesService`, o tipo `Category` e o `buildCategory` (testes) de `categories/` (`transactions-page.ts`, `transaction-form.ts`, `transactions-filters.ts`, `transactions-table.ts`), até uma refatoração mover essas peças para `shared/`; refatorar agora mexeria em três features, contra o princípio V. **Encerrada em 2026-11-29**: as peças foram para `shared/` (alterações de 2026-11-29 da [001](../001-categorias/plan.md) e da [004](../004-contas/plan.md)).
- Contrato (F2 e IV): consome `transactions-api.yaml` e a lista de `categories-api.yaml` como estão ([`back/docs/api.md`](../../../../back/docs/api.md)); `Transaction`, `TransactionInput` e `Category` espelham os schemas. O contrato declara `dateRef` como `date-time`, embora a API aceite a data sem hora que o front envia: é documentação do back, sem efeito aqui.
- Rotas (F2): `/transactions`, a raiz (`''` redireciona) e os parâmetros `categoryId` e `month`, lidos uma vez do `snapshot`; nenhum caminho renomeado.
- Banco (F3): nenhuma migration.
- Material (F4): `mat-table`, chips (cores por tokens `--mat-chip-*` com `light-dark()`, pela diretiva `MatChipColor`), diálogo, datepicker, button-toggle, select, menu, snackbar, tooltip e spinner; os quatro `.scss` da feature têm de 5 a 18 linhas.
- Segurança (II): textos interpolados nos templates, sem `innerHTML` nem `bypassSecurityTrust*` (SC-008, teste C13); as mensagens de erro são `ProblemDetails.detail` ou a padrão, via `MatSnackBar.open` (`transactions-page.ts`); parâmetros por `HttpParams`; nenhum `console.*`, e toda requisição das mutações trata o erro, então nada chega ao `ErrorHandler` global. O texto da busca vai na query string porque o contrato é do back, que não registra URLs. A integridade do dado digitado (data, valores com mais de 13 algarismos inteiros) foi corrigida em [data-digitada-como-mes-dia-ano](../../bugs/data-digitada-como-mes-dia-ano/) e [valor-com-muitos-algarismos](../../bugs/valor-com-muitos-algarismos/); a faixa e a escala do valor, no back, em [valor-sem-faixa-e-escala](../../../../back/docs/bugs/valor-sem-faixa-e-escala/).
- Performance (III): filtros e ordenação na API (`transactions.service.ts`); categorias só ao abrir e em "Recarregar"; busca com `debounce` de 300 ms; rota lazy; o `httpResource` aborta a carga anterior. A consulta repetida e o clique repetido em "Excluir" foram corrigidos ([consulta-repetida-sem-mudanca](../../bugs/consulta-repetida-sem-mudanca/), [clique-repetido-em-excluir](../../bugs/clique-repetido-em-excluir/)). Budgets do `angular.json` respeitados (referência: Initial total de 633,08 kB, chunk `transactions-page` de 41,61 kB). A lista sem paginação fica aceita até uma medição mostrar lentidão.
- Idioma: rótulos do calendário em português, via `PtBrDatepickerIntl` provido no `MonthField` e no `TransactionForm`, sem mexer no bundle inicial ([calendarios-em-ingles](../../bugs/calendarios-em-ingles/)).
- Dependência nova: nenhuma.

## Mudanças

- **Telas e componentes**: `TransactionsPage` guarda o estado (signals `filters`, `filtersVisible`, `sort`, `deleting`, `restoring` e dois `httpResource`s), faz as mutações, mostra os snackbars e oferece "Desfazer" recriando a transação. `TransactionsFilters` (Signal Forms), `TransactionsTable` (agrupa por dia e pinta a etiqueta com `MatChipColor`) e `TransactionForm` (diálogo com Reactive Forms e `PtBrDateAdapter`) são de apresentação. Do `shared/`: `page-header`, `sort-menu`, `month-field`, `mat-chip-color`, `date-utils`, `shallow-equal`, `reload-when-idle` e `datepicker-intl`.
- **Serviços e tipos**: `TransactionsService.list` monta `{ url, params }` a partir dos filtros e da ordenação; `create`, `update` e `delete` devolvem `Observable`s. Tipos em `transactions/types/`.
- **`docs/design.md`**: sem mudança permanente.

## Decisões

Detalhadas em [research.md](./research.md); em resumo:

- **Dados e estado**: a página é dona do estado, e filtragem e ordenação vão para a API (FR-031), com recarga da lista a cada mutação, porque a presença e a posição da transação dependem dos filtros e da ordenação.
- **Consulta repetida**: `shallowEqual` no `equal` dos signals `filters` e `sort` da página, e não no menu de ordenação nem no `MonthField` compartilhados.
- **Exclusão**: o guarda `deleting` por id e o `reloadWhenIdle`, que repete a recarga quando a lista já está carregando, evitam o segundo pedido e a perda do "Desfazer"; "Desfazer" recria a transação, porque a API não desfaz exclusões.
- **Datas**: o dia do calendário, sem fuso (`DateUtils`); a data digitada é lida pelo `PtBrDateAdapter`.
- **Estados**: as linhas esperam as duas listas, porque cada uma depende do nome e da cor da categoria.

## Testes previstos

Um `*.spec.ts` ao lado de cada arquivo (service, página, tabela, filtros e formulário, mais os de `shared/` e `app.routes.spec.ts` para a raiz). Os testes de caracterização do comportamento já existente e aceito (`research.md` → Decisões do usuário), conferidos quebrando de propósito o comportamento coberto: `categoryId` malformado e inexistente (FR-028), raiz → `/transactions` (FR-002), recarga sem indicador (FR-008), estrutura de rolagem (FR-011; a rolagem real é conferida à mão), campo "Data" vazio, formulário sem categoria, valor com ponto, milhar e sinal, contador "N/255" (FR-014), exclusão e restauração recusadas (FR-021, FR-022), `categoryId` com `month` juntos e marcação como texto (SC-008, FR-032). Cada bug corrigido tem o seu teste de reprodução. Ainda sem teste, por serem desvios abertos: FR-016, FR-017, FR-019, o zero em FR-014 e o dia escolhido no "Mês" em FR-024.

## Riscos

- Os desvios abertos (FR-017, FR-019, FR-024) são defeitos com destino no fluxo de bugs, não exceções. A correção da FR-024 mexe no `shared/month-field`, usado também por categorias e relatórios, e deve considerar as três páginas.
- O teste de estilos do cabeçalho e da rolagem roda em jsdom, que não mede layout.

## Verificação

`npx ng test --watch=false`, `npm run lint` e `npm run build` sem erro nem estouro de budget. À mão, com a API no ar e duas categorias, numa janela de 1366×768: lista com etiquetas e valores; só a lista rolando com os filtros à vista; criar, editar, excluir e desfazer; filtros, ordenação e endereços (`?month=2026-09`, `?categoryId=<id>`, `?month=setembro`); com a API parada, "Recarregar" mostra o erro. Na aba Rede, abrir a página faz uma consulta de transações e uma de categorias, cada mudança de filtro ou de ordenação, uma de transações, e repetir a mesma escolha, nenhuma (SC-007).

## Alteração de 2026-11-16: paginação

Entrega o FR-033, o FR-034 e o SC-009 da spec com as peças genéricas da [005](../005-paginacao/plan.md). Depende do contrato `transactions-api.yaml` 3.0.0 e do `categories-api.yaml` 2.0.0 do back (`5bdaafa`). A exceção à F1 que permite a `transactions/` importar o `CategoriesService` continua a mesma. Isto supera, na Conferência acima, "A lista sem paginação fica aceita até uma medição mostrar lentidão" e as mesmas premissas no [research](./research.md).

### Mudanças

- **`TransactionsService`**: `list(filters, sort, page)` acrescenta `page` e `pageSize`.
- **`transactions-page`**:
  - um `httpResource<PagedList<Transaction>>`, com `urlPaging(() => [filters(), sort()])`, `watch` e o `app-list-paginator`;
  - as categorias passam a vir de um `rxResource` sobre `CategoriesService.listAll()`, buscadas só ao abrir e em "Recarregar";
  - `categoryId`, `accountId` e `month` continuam lidos do endereço, ao lado de `page` e `pageSize`;
  - no `.scss`, só as linhas rolam.
- **`transactions-table`**: recebe `Resource<PagedList<Transaction> | undefined>` para as transações. As categorias e as contas continuam `Resource<…[] | undefined>`.
- **`contracts/transactions-ui.md`**: as requisições, as respostas, o paginador e o endereço.

### Tarefas

- [X] T001 Testes: `transactions.service.spec.ts` (`page` e `pageSize`). Implementar: o service.
- [X] T002 [P] Testes: `transactions-table.spec.ts` (linhas a partir de `items`). Implementar: a tabela.
- [X] T003 Testes: `transactions-page.spec.ts`. Cobrir:
  - o paginador, como no T003 da 001, incluindo uma só consulta ao mudar um filtro estando na página 3;
  - `?categoryId=…&page=2` juntos;
  - as categorias por `listAll`, sem nova busca a cada troca de página ou de filtro;
  - a falha de uma página das categorias virando "Não foi possível carregar as transações." e bloqueando "Nova transação".

  Implementar: a página. Depende de T001 a T004 da 005, do T001 da 001 e do T013 da 004.
- [X] T004 Atualizar `contracts/transactions-ui.md`.

## Alteração de 2026-12-18: rolagem infinita, seleção e ordenação por coluna

Entregue pelo plano da [005](../005-paginacao/plan.md#alteração-de-2026-12-18-rolagem-infinita-seleção-e-ordenação-por-coluna), que reúne as peças comuns e as adoções das três listas.

## Alteração de 2026-12-22: exclusão em massa

**Spec**: cenários 24 a 33, FR-036 a FR-044, SC-011 a SC-014 · **Contrato consumido**: `POST transactions/batch/delete` ([back 002](../../../../back/docs/features/002-transacoes/contracts/transactions-api.yaml), 3.3.0, já entregue) · **Depende de**: T026 a T029 da [005](../005-paginacao/plan.md)

### Conferência com as regras

- Organização (F1): HTTP só no `TransactionsService`; a página guarda o estado e orquestra; o diálogo é de apresentação e recebe a exclusão pronta, como o `TransactionForm`. O `ConfirmDialog` da importação não serve: é interno de outra feature e fecha antes da resposta.
- Contrato (F2, IV): os tipos espelham `{ ids }` e `{ deleted }`, sem campos supostos. Rotas inalteradas. O back não muda.
- Segurança (II): a API valida os ids e o limite; os textos vão por interpolação, sem `innerHTML`; nada em log.
- Performance (III): SC-012 e SC-013. Sem preparação, nenhuma consulta além da exclusão e da recarga; com ela, páginas de 100 pedidas juntas depois da primeira (`fetch-all-pages.ts`).
- Material (F4): `MatDialog`, `matButton` e `MatProgressSpinner`. Dependência nova: nenhuma.

### Mudanças

- **`types/transaction-batch-delete.ts`**: o pedido, a resposta e `MAX_DELETE = 2000`.
- **`transactions.service.ts`**: `deleteMany(ids)`; `listWhole(filters)`, com `fetchWholeList` e os mesmos parâmetros de filtro do `list` (extraídos para um método privado).
- **`components/delete-selected-dialog/`**: título, "Esta ação não pode ser desfeita.", o aviso "A lista mudou…", "Cancelar" (foco inicial) e "Excluir". Recebe `{ count, clickedCount, delete }`; enquanto a API responde, `disableClose` e spinner, como em `transaction-form.ts`. Uma falha o deixa aberto e pronto para repetir.
- **`components/delete-selected-button/`**: o botão "Excluir <N>", o motivo do limite ao lado (ligado por `aria-describedby`) e o andamento, com um `role="status"` para leitores de tela. Usa `disabledInteractive`, para não perder o foco ao ser desabilitado; como o clique continua disparando (`transactions-table.html:99`), o componente não emite no andamento, acima do limite nem na recarga.
- **`transactions-page`**: o botão, primeiro no cabeçalho; a preparação; o diálogo; e o resultado. Um só total à vista (`shownTotal`) alimenta o contador e o botão, e vale zero enquanto a tabela não mostra linhas: no erro e também enquanto categorias ou contas não têm valor (falha, ou nova carga depois dela).

### Decisões

- **Quando preparar**: `selection.isAll()` e menos itens carregados que o total. Nos outros casos, não há consulta.
- **Quais ids**: as carregadas marcadas, mais, com preparação, as da leitura que não estão carregadas nem desmarcadas; cada id uma vez. Uma carregada marcada que não veio na leitura continua no conjunto, e uma desmarcada nunca entra. O conjunto é calculado antes de qualquer `keep`. Vazio, com ou sem preparação, é o "não sobrar nenhuma" do FR-039: nenhum diálogo, nenhum pedido.
- **Ids fixados ao abrir o diálogo**: repetir depois de uma falha envia os mesmos, e nada do que mudar por baixo os altera (FR-043, SC-014).
- **Cancelar a preparação**: um só ponto (`cancelPreparation`), chamado pelas ações da página e por um `effect` sobre os filtros, a ordem, `selection.changes` e `reloading`. Carregar mais linhas ao rolar não cancela. A saída da página também cancela, por `takeUntilDestroyed` só na preparação (um `effect` destruído não roda). A resposta de uma preparação cancelada nunca abre o diálogo.
- **Desmarcadas depois da preparação**: com a leitura inteira (`whole`), e depois de calcular os ids a excluir, a página chama `selection.keep(…, true)` com a união de todos os ids da leitura, inclusive os desmarcados, e de todos os carregados. Assim só é esquecida a desmarcada que não está em nenhum dos dois, o que corrige o contador mesmo que o usuário desista (FR-032 da 005).
- **Fechar depois de uma falha recarrega**: a página guarda que houve falha e, no `afterClosed`, recarrega se nada foi excluído.
- **Saída com o pedido em andamento**: a assinatura da exclusão não termina com o diálogo nem com a página, para a mensagem aparecer; com a página destruída, só a mensagem roda, sem recarga nem foco.
- **Foco**: no sucesso, vai para "Recarregar" no `afterClosed`, depois de o Material restaurar o foco; quando não sobra nenhuma a excluir, sem diálogo, logo depois de limpar a seleção; ao desistir, volta ao botão (padrão do Material).

### Testes previstos

| Arquivo | Testes |
| --- | --- |
| `transactions.service.spec.ts` | corpo e rota de `deleteMany`; `listWhole` com cada filtro e várias páginas |
| `delete-selected-dialog.spec.ts` | singular, plural e "2.000" (FR-040, FR-044); aviso só quando a quantidade mudou; foco em "Cancelar"; sem fechar nem repetir durante a resposta (FR-041); falha deixa aberto e repetir chama de novo (FR-043) |
| `delete-selected-button.spec.ts` | texto e nome acessível; ausente com zero; 2.000 habilitado e 2.001 desabilitado com o motivo associado (FR-038); andamento anunciado (FR-039); nenhum evento ao clicar no andamento, acima do limite e na recarga |
| `transactions-page.spec.ts` | cenários 24 a 33; ids exatos enviados, sem as desmarcadas (FR-037), inclusive com uma carregada marcada ausente da leitura, uma carregada desmarcada ausente da leitura e um id repetido; cancelar o diálogo depois da preparação e excluir de novo mantém as desmarcadas de fora; conjunto vazio sem preparação não abre o diálogo nem faz pedido; preparação com os filtros em uso, falha, limite ultrapassado e nenhuma restante; cada causa de cancelamento, inclusive sair da página, e rolar não cancela; botão ausente no erro (também de categorias e contas) e desabilitado na recarga; resposta com `deleted` menor e zero; recarga ao fechar depois da falha; foco com o diálogo real, depois de fechado, e no caso sem diálogo; navegação com o pedido em andamento; quantidade de consultas (SC-012); "Excluir" da linha e "Desfazer" inalterados |

### Riscos

- **Exclusão irreversível**: um erro na escolha dos ids apaga dados. Por isso os testes conferem o corpo enviado, e não só a quantidade.
- **Teste em dados reais**: o banco local tem transações do usuário. O teste de uso e a medição usam só transações criadas para isso, num mês próprio e com esse filtro aplicado, e conferem o total do banco antes e depois.

### Tarefas

#### Lote 2: service, diálogo e botão

- [X] T005 Testes: `transactions.service.spec.ts` (FR-037, FR-041). Implementar: os tipos, `deleteMany` e `listWhole`
- [X] T006 [P] Testes: `delete-selected-dialog.spec.ts` (FR-040, FR-041, FR-043, FR-044). Implementar: o diálogo
- [X] T007 [P] Testes: `delete-selected-button.spec.ts` (FR-036, FR-038, FR-039, FR-044). Implementar: o botão
- [X] T008 Suíte, lint e build verdes

#### Lote 3: página

- [X] T009 Testes: `transactions-page.spec.ts` (cenários 24 a 33, FR-036 a FR-043, SC-012, SC-014)
- [X] T010 Implementar: `transactions-page`
- [X] T011 Suíte, lint e build verdes

#### Depois dos lotes (agente principal)

- [X] T012 Medir o SC-013 com 2.000 transações criadas pelo lote da API num mês próprio, e excluí-las pela tela
- [X] T013 Teste de uso com o agente `end-user` (cenários 24 a 28), só com transações criadas para isso
- [X] T014 Atualizar `docs/design.md` (obrigatória): a seleção pode ter ação, com o botão no cabeçalho e o motivo do limite ao lado; a desmarcada nunca é esquecida; o diálogo de confirmação que espera a resposta
- [X] T015 Revisão final com o agente `reviewer`

### Execução

- **T012 (SC-013)**: 2.000 transações num mês próprio, 100 carregadas, em 1366×768: o diálogo abriu em 69 a 273 ms (5 vezes; meta de 2 s). A exclusão das 2.000 e a lista atualizada levaram 222 ms. O total do banco voltou ao de antes (10.483) depois da medição e do teste de uso.
- **T013 (teste de uso)**: os cenários 24 a 28 funcionaram. Corrigido: em 1024 px, o motivo do limite empurrava "Nova transação" para fora; agora ocupa duas linhas. Já existiam: em 1024 px, o filtro "Mês" e a coluna de ações ficam cortados. Marcar todas em dois cliques é o FR-023 da 005.
- **Fora do previsto**: "Voltar" pode fechar o diálogo com o pedido em andamento e a página ainda aberta; se o pedido falhar depois, a lista também recarrega (FR-043), com teste visto falhar antes.
- **T015 (revisão final)**: aprovada, com 3 achados LOW. Corrigidos: a preparação também é cancelada quando uma navegação começa, e não só quando a página é destruída (teste visto falhar antes), e `paged-list.ts` ganhou o seu spec. Aceito e registrado na spec: a desmarcada pulada por duas mudanças de outra janela na mesma leitura.
- **Suíte**: 1.529 testes, lint e build verdes. A suíte junto do lint e com o ambiente no ar teve 9 falhas espalhadas, sem erro de asserção; sozinha, passou inteira.
