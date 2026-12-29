# Plano: Gestão de transações

**Spec**: [spec.md](./spec.md) · **Entregue em**: `e67d201` (página), `ef291ee` (testes de caracterização) · **Pesquisa**: [research.md](./research.md)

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

Um `*.spec.ts` ao lado de cada arquivo (service, página, tabela, filtros e formulário, mais os de `shared/` e `app.routes.spec.ts` para a raiz). Os testes de caracterização do comportamento já existente e aceito (`research.md` → Decisões do usuário), conferidos quebrando de propósito o comportamento coberto: `categoryId` malformado e inexistente (FR-028), raiz → `/transactions` (FR-002), recarga sem indicador (FR-008), estrutura de rolagem (FR-011; a rolagem real é conferida à mão), campo "Data" vazio, formulário sem categoria, valor com ponto, milhar e sinal, contador "N/255" (FR-014), exclusão e restauração recusadas (FR-021, FR-022), `categoryId` com `month` juntos e marcação como texto (SC-008, FR-032). Cada bug corrigido tem o seu teste de reprodução.

## Riscos

- Os três últimos desvios foram corrigidos em 2026-12-27: [`salvar-fora-do-filtro`](../../bugs/salvar-fora-do-filtro.md) (FR-017), [`nova-transacao-sem-categoria`](../../bugs/nova-transacao-sem-categoria.md) (FR-019) e [`dia-no-campo-mes`](../../bugs/dia-no-campo-mes.md) (FR-024).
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

### Execução

- **SC-013**: 2.000 transações num mês próprio, 100 carregadas, em 1366×768: o diálogo abriu em 69 a 273 ms (5 vezes; meta de 2 s). A exclusão das 2.000 e a lista atualizada levaram 222 ms. O total do banco voltou ao de antes (10.483) depois da medição e do teste de uso.
- **Teste de uso**: os cenários 24 a 28 funcionaram. Corrigido: em 1024 px, o motivo do limite empurrava "Nova transação" para fora; agora ocupa duas linhas. Já existiam: em 1024 px, o filtro "Mês" e a coluna de ações ficam cortados. Marcar todas em dois cliques é o FR-023 da 005.
- **Fora do previsto**: "Voltar" pode fechar o diálogo com o pedido em andamento e a página ainda aberta; se o pedido falhar depois, a lista também recarrega (FR-043), com teste visto falhar antes.
- **Revisão final**: aprovada, com 3 achados LOW. Corrigidos: a preparação também é cancelada quando uma navegação começa, e não só quando a página é destruída (teste visto falhar antes), e `paged-list.ts` ganhou o seu spec. Aceito e registrado na spec: a desmarcada pulada por duas mudanças de outra janela na mesma leitura.
- **Suíte**: 1.529 testes, lint e build verdes. A suíte junto do lint e com o ambiente no ar teve 9 falhas espalhadas, sem erro de asserção; sozinha, passou inteira.

## Alteração de 2026-12-25: descrição obrigatória e data como dia

**Specs**: "Alteração de 2026-12-25" de [transações](./spec.md) (FR-045 a FR-047, SC-015 e SC-016), [importação](../006-importacao-de-transacoes/spec.md) (FR-061 a FR-067, SC-013 e SC-014) e [relatórios](../003-relatorios/spec.md) (FR-022, FR-023 e SC-010) · **Contratos consumidos**: transações 5.0.0; importação, lotes e transações do mês 2.0.0, já entregues em `076a42a`. As três mudanças ficam neste plano, porque saíram juntas. Feature pequena: ajustes em telas que existem, sem mudar contrato, dados nem segurança. Spec e plan aprovados pelo usuário em 2026-12-25, num portão só.

### Conferência com as regras

- Organização (F1): cada mudança fica na feature dela; só `DateUtils`, de `shared/`, serve às três. O diálogo de exclusão das transações não serve aos layouts: é interno de outra feature.
- Contrato (F2, IV): `description` passa a `string` onde a API a exige. Continua `string | null` na linha da prévia, que pode ser inválida. Rotas inalteradas. O back não muda.
- Banco (F3): depende da migration `RequireTransactionDescriptionAndStoreDateAsDay`, já no back. Desfeita, as descrições preenchidas ficam e a data volta a vir com hora, que o front continua lendo; a API anterior também aceita só o dia. Com a cópia do banco de antes da migration, voltam transações sem descrição: as telas funcionam, com a célula e o chip vazios e "null" no nome do checkbox. Nesse caso, o front volta junto com o back.
- Material (F4): `mat-error`, `MatSelect` e `MatDialog`. Dependência nova: nenhuma.
- Segurança (II): a API continua validando tudo; textos por interpolação.
- Performance (III): nenhuma requisição a mais. Um layout antigo não lê o arquivo até a coluna ser escolhida.

### Mudanças

- **`shared/date/utils/date-utils.ts`**: `toApiDate` devolve só o dia (`toDateKey`); `fromApiDate` continua cortando a hora, se vier.
- **`transactions/`**: em `transaction-form`, `Validators.required` e `Validators.pattern(/\S/)` na descrição, com o `mat-error`, e a descrição sem espaços nas pontas no envio; em `transactions-table`, o nome do checkbox sem o texto alternativo (`transactions-table.html:25`) e o dia a partir de `date.slice(0, 10)`, sem `'UTC'` (`:25` e `:37`); `description: string` em `types/transaction.ts`.
- **`reports/`**: em `transactions-list.html`, o chip só com a descrição (`:20`) e o dia do mesmo jeito (`:13`); `description: string` em `types/report.ts`.
- **`transaction-import/reading/reading-draft.ts`**: a coluna da descrição obrigatória e o número de colunas de 3 a 100 em `validateReadingDraft`; `sameReading` compara os valores também entre definições inválidas, com o separador já resolvido; e uma função que diz se uma leitura tem o campo de descrição.
- **`transaction-import/components/reading-form/`**: sai "Nenhuma" (`NO_COLUMN`), e o campo guarda `null`, como os outros dois.
- **`transaction-import/components/delete-layout-dialog/`** (novo): os textos do cenário 38, "Cancelar" com o foco inicial e "Excluir", que espera a API, como o `delete-selected-dialog` das transações.
- **`transaction-import/pages/layouts-page/layouts-page.ts`**: `delete` abre esse diálogo para um layout antigo e mostra "Layout excluído." sem "Desfazer"; os outros seguem como hoje.
- **`transaction-import/pages/import-page/import-page.ts`**: `chooseLayout` e `discardChanges` abrem a definição quando ela é inválida, e `discardChanges` então tira a prévia e a leitura, em vez de chamar `settleDefinition`.
- **`transaction-import/pages/import-page/import-preview.ts`**: sai `toIsoDate`, porque a linha já tem o dia; o aviso de duplicada perde o caso sem descrição; `isValid` passa a exigir a descrição.
- **`docs/design.md`**, "Confirmação": uma exclusão que costuma oferecer "Desfazer" pede confirmação quando o item não pode ser recriado, com o motivo no diálogo.

### Decisões

- **Mostrar o dia por `slice(0, 10)`, e não só tirar o `'UTC'`**: o `DatePipe` lê `2026-11-30` como dia local, então o resultado é certo em qualquer fuso. Com hora, sem o corte, ele converteria para o fuso do computador. O corte cobre os dois formatos (F3).
- **Mínimo de 3 colunas na tela, embora a API aceite 1**: três campos obrigatórios em colunas diferentes nunca cabem em menos. Sem isso, um layout antigo de 2 colunas ficaria sem saída: cada escolha esvaziaria outra coluna, sem dizer por quê.
- **Abrir a definição nas duas ações, e não no `linkedSignal` de `definitionOpen`**: ligado ao layout, o painel fecharia sozinho quando a lista recarregasse depois de "Salvar alterações".
- **Confirmar a exclusão de um layout antigo**: "Desfazer" o recriaria, e a API recusa. Descartei oferecer "Desfazer" e mostrar a recusa, porque o layout já estaria perdido.
- **`Validators.pattern(/\S/)`**: `Validators.required` aceita só espaços. O `\S` do JavaScript trata o espaço não separável como espaço, como a API.

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `date-utils.spec.ts` | o dia enviado; a leitura com e sem hora |
| `transaction-form.spec.ts` | vazia, só espaços e espaço não separável não enviam e mostram o erro (FR-045); a edição (cenário 35); espaços nas pontas cortados; o dia enviado, por fuso (SC-016) |
| `transactions-table.spec.ts`, `transactions-list.spec.ts` | o dia com e sem hora em America/Sao_Paulo, UTC e Asia/Tokyo (SC-010, SC-016), o divisor, o nome do checkbox (FR-047) e o chip (FR-022) |
| `reading-draft.spec.ts`, `reading-form.spec.ts` | a coluna obrigatória e sem "Nenhuma" (FR-061), de 3 a 100 colunas (FR-067) e a comparação entre definições inválidas (FR-062) |
| `import-page.spec.ts`, `describe('layout without description')` | cenários 35 e 36; nenhuma leitura até a coluna ser escolhida; o que "Alterações não salvas" diz; descartar depois de completar (FR-063), inclusive com uma leitura em andamento; o painel aberto depois de salvar; um layout de 2 colunas; sem conta padrão |
| `import-preview.spec.ts`, `preview-rows.spec.ts` | o aviso de duplicada (FR-065), o dia enviado em cada fuso (FR-066) e a linha sem descrição (cenário 39) |
| `layout-dialog.spec.ts` | editar um layout antigo (cenário 37) e o foco no primeiro erro |
| `delete-layout-dialog.spec.ts`, `layouts-page.spec.ts` | os textos, o foco, cancelar, a espera e a falha; sem "Desfazer" no layout antigo, e com ele nos outros (FR-064) |

**Testes que mudam de expectativa**, porque a spec mudou o comportamento: os que citam a transação sem descrição ou "Nenhuma" na coluna dela (`transaction-form.spec.ts:165` e `:382`, `transactions-table.spec.ts:361`, `transactions-page.spec.ts:1358`, `transactions-list.spec.ts:67`, `import-preview.spec.ts:411` e `:491`, `preview-rows.spec.ts:33`, `reading-draft.spec.ts:120`, `:200`, `:251`, `:291` e `:382`, `reading-form.spec.ts:107`, `:119`, `:200` e `:314`, `import-page.spec.ts:936`), os do mínimo de colunas (`reading-draft.spec.ts:105` e `:136`, `reading-form.spec.ts:259`) e os da data enviada com hora. Cada um passa a conferir a regra nova; nenhum sai sem substituto. As fixtures passam à data sem hora, e a com hora fica nos testes dos dois formatos.

### Riscos

- **Banco local do usuário**: ele ainda não tem a migration, e um `docker compose up` nesta branch a aplicaria (T060 do [plan do back](../../../../back/docs/features/002-transacoes/plan.md)). Os testes do front rodam sem banco, e o teste de uso usa containers próprios, com um banco descartável e dados fictícios. O compose da raiz e o do `back/` não sobem.
- **Layout antigo no teste de uso**: a API não aceita criar um. Ele entra por SQL, só no banco descartável.

### Resultado

- **Teste de uso**: os 14 passos deram certo num banco descartável, com transações que a migration preencheu e layouts antigos de 2 e de 3 colunas; a API não respondeu nenhum 500. Uma falha desta entrega: em "Editar layout" de um layout antigo de 3 colunas, "Salvar" parecia não fazer nada, porque o campo com erro estava abaixo da rolagem. Corrigida com teste primeiro: o foco vai ao primeiro campo com erro (`layout-dialog.ts`, `focusFirstError`).
- **Ficaram de fora**, por já serem assim antes: o que um layout sem conta e sem categoria padrão faz com as da tela (006 FR-030 e FR-036) e detalhes visuais, anotados nas partes 4 e 6 do [ROADMAP.md](../../../../ROADMAP.md).
- **Revisão final**: aprovada, com um achado LOW, já corrigido: as decisões antigas de data e de descrição no `research.md` ganharam uma nota, e as dos relatórios também.

## Alteração de 2026-12-27: a spec só com o que vale hoje

Pela regra "A spec diz o que vale hoje" do `AGENTS.md`, antes do R58 do `ROADMAP.md`. Só documentação: nenhum comportamento muda. A [spec](./spec.md) era o texto original com quatro alterações empilhadas; agora é um texto só, por assunto. As seções acima deste plano, o [research](./research.md) e o contrato da tela (removido depois, ver [`docs/historico.md`](../../historico.md)) citam a spec como ela era na data deles; a última versão com as alterações é a do commit `9f7055b`.

O que ficou manteve o número. O que saiu, e onde está a regra de hoje:

| Saiu | Hoje |
| --- | --- |
| FR-023, cenário 17 (exibir e ocultar os filtros) | filtros sempre à vista: FR-035 |
| FR-027, cenário 19 (menu de ordenação) | FR-035 |
| FR-033 (paginação) | FR-035; os filtros do endereço: FR-028 |
| SC-009 | SC-010 |
| cenário 36 (transação antiga sem descrição) | caso-limite de "Registrar e corrigir" |

Decisões:

- **Os números ficam fixos também nos cenários**, como na [006](../006-importacao-de-transacoes/plan.md).
- **A conta entra nos requisitos da página**, onde ela já está na tela: coluna, campo, filtro, endereço, "Recarregar", falha ao carregar e "Desfazer". As regras dela continuam na [004](../004-contas/spec.md); aqui, só a citação.
- **Uma frase vencida saiu**: a de uma recusa da API "sem mensagem". Desde a [feature 007 do back](../../../../back/docs/features/007-validacao-de-entrada/spec.md), toda recusa traz o motivo em português, e a mensagem padrão aparece quando a API não responde.
- **Como evitar a consulta repetida** (a comparação por conteúdo, no estado da página) era detalhe de implementação no FR-031: está nas Decisões deste plano.
- **As tarefas entregues (T001 a T039) saíram deste plano**, pela regra do `AGENTS.md`; a próxima é a T040. As medições já estavam em "Execução" e "Resultado".

Revisão final (`reviewer`, 2026-12-27): aprovada. Conferiu 231 itens das duas specs antigas, com os casos-limite e o "Fora de escopo", e nenhuma regra se perdeu. Os quatro achados, um médio e três baixos, eram citações a tarefas que saíram, a conta em três itens da 002 e as metas de tempo da 005; estão corrigidos.

## Alteração de 2026-12-27: a tela aberta se atualiza sozinha

R58 do `ROADMAP.md` · **Spec**: cenários 38 a 42, FR-048 a FR-052, SC-017 e SC-018, com ajustes no FR-016, no FR-031 e no SC-010, e no FR-014 da [004](../004-contas/spec.md). Feature pequena: só o front, sem mudar contrato, dados nem segurança. Spec e plan aprovados pelo usuário em 2026-12-27, num portão só.

**Causa**: quem recarrega depois de uma mudança é a página que a pediu. Se a pessoa já saiu dela, a `infiniteList` destruída busca a lista de novo sem ninguém ver (`infinite-list.ts:156`), ou a página não faz nada (`row-deletion.ts:98`, `transactions-page.ts:324`, `import-page.ts:277`). A página aberta não fica sabendo.

### Conferência com as regras

- Organização (F1): o aviso serve a quatro features e fica em `shared/`; nenhuma feature importa outra.
- Contrato e banco (F2, F3): nada muda. Material (F4): nenhum componente novo. Dependência nova: nenhuma.
- Segurança (II): nenhum dado passa pelo aviso; cada tela busca os seus na API.
- Performance (III): só nas mudanças que terminam depois da saída, a tela aberta faz as consultas de um "Recarregar" (1 em Contas e em Categorias, 3 em Transações, 5 em Relatórios, com até 100 linhas), e a consulta que ninguém via deixa de existir.

### Mudanças

- **`shared/late-changes/late-changes.ts`** (novo): o serviço `LateChanges`, com `notify()` e o observable `landed`, sem dados; e `reloadOnLateChange(reload)`, que a página chama no construtor e que para de ouvir quando ela é destruída.
- **`shared/paging/infinite-list.ts`**: `reload()` numa lista destruída chama `notify()` e não busca nada. Isso cobre criar, editar, excluir uma transação e todo "Desfazer", que já passam por ele.
- **`shared/delete-with-transactions/row-deletion.ts`**: uma exclusão aceita depois da saída chama `notify()`; as recusas seguem sem recarregar.
- **`transactions-page.ts`**: ouve o aviso e recarrega a lista, as categorias e as contas, as duas últimas por `reloadWhenIdle`; `deleteMany` deixa de parar quando a página foi destruída; a mensagem de salvar só fala dos filtros com a página aberta (FR-052).
- **`accounts-page.ts` e `categories-page.ts`**: ouvem o aviso e chamam o próprio `reload()`.
- **`reports-page.ts`**: ouve o aviso e recarrega os cinco blocos por `reloadWhenIdle`.
- **`import-page.ts`**: um envio aceito depois da saída chama `notify()`.
- **Documentos**: `docs/design.md` ("Mensagens" e listas) e a skill `scaffold-feature` dizem que uma página com lista chama `reloadOnLateChange`.

### Decisões

- **Avisar só quando a página já saiu, e não em toda mudança.** A alternativa era cada service avisar sempre e a página só ouvir. É mais uniforme, mas trocaria o caminho de toda recarga de hoje e mudaria três testes do `row-deletion.spec.ts`, para resolver um caso que só existe depois da saída. Assim, uma mudança que termina na própria tela não passa pelo aviso.
- **O aviso mora no `reload()` da lista**, porque toda página já o chama ao terminar uma mudança. Uma mudança nova ganha a regra sem ninguém lembrar dela.
- **O aviso não diz o que mudou.** A tela aberta faz o mesmo que "Recarregar". Separar por tipo pouparia no máximo duas consultas em Transações, num caso raro, e pediria uma tabela de quem depende de quem.
- **`reloadWhenIdle` só no aviso.** O Angular ignora um `reload()` durante uma carga, e a tela ficaria com os dados de antes (FR-050). Os botões continuam com o `reload()` simples: em Relatórios, a troca de mês chama `reload()` logo depois de mudar o mês, e a versão que espera buscaria os cinco blocos duas vezes.
- **Um interceptor HTTP foi descartado**: saberia de toda escrita num lugar só, mas teria de reconhecer rotas (a leitura do arquivo também é um `POST`), e a regra ficaria escondida de quem lê a página.

**Prova numa cópia do front**: os 1.757 testes atuais passam sem mudar nenhuma expectativa. De 14 testes novos, 10 falham no código de hoje, e os 14 passam com a solução; os outros 4 protegem o que já vale: a recusa que não atualiza nada, e as linhas, o foco e o texto em digitação de uma lista que recarrega.

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `late-changes.spec.ts` | a página recarrega a cada aviso e para de ouvir ao ser destruída |
| `infinite-list.spec.ts` | `reload()` depois da saída não busca nada e avisa uma vez (FR-049); com a página aberta, não avisa |
| `row-deletion.spec.ts` | exclusão na hora e pelo diálogo aceitas depois da saída avisam; recusadas, não (FR-051) |
| `transactions-page.spec.ts` | o aviso recarrega a lista, as categorias e as contas uma vez (SC-018), também durante a primeira carga (FR-050), mantendo filtros, ordenação e seleção (cenário 40); "Desfazer", salvar e excluir várias depois da saída avisam; a mensagem sem os filtros (FR-052); uma exclusão em preparo é cancelada (FR-039) |
| `accounts-page.spec.ts`, `categories-page.spec.ts` | o aviso recarrega a lista uma vez, com o mês e os filtros, mantendo as linhas, o foco e o texto em digitação (cenário 40), e cancela uma exclusão em preparo |
| `reports-page.spec.ts` | o aviso recarrega os cinco blocos uma vez, com o mês; durante a carga, cada um é lido de novo quando ela termina (FR-050); dois avisos na mesma carga custam uma leitura a mais |
| `import-page.spec.ts` | o envio aceito depois da saída avisa uma vez (cenário 39); recusado, ou com a página aberta, não |

**Execução**: 37 testes novos, com a suíte em 1.794. Nove quebras feitas de propósito numa cópia (tirar cada aviso, trocar o `reloadWhenIdle` pelo `reload()`, não cancelar o preparo) derrubam ao menos um teste cada.

**Teste de uso** (2026-12-27, no banco em memória): os cenários 38 a 42 se confirmaram, e "Recarregar" não mudou nada depois de nenhuma atualização. No 39, com a API pausada entre o envio e a saída, cada bloco de Relatórios foi lido uma vez mais depois do registro (FR-050). No 42, Contas não fez nenhum pedido.

**Revisão final** (`reviewer`, 2026-12-27): aprovada, com um achado baixo, uma condição que faltava na skill `scaffold-feature`, já corrigido.

### Riscos

- **Uma página nova que não ouve o aviso** fica como as de hoje, sem erro nenhum. A skill `scaffold-feature` passa a citá-lo.
- **A importação é rápida demais para sair no meio.** No teste de uso, a API é pausada (`docker compose -f compose.uso.yaml pause api`) entre o envio e a troca de tela.

## Alteração de 2026-12-27: os campos desabilitados na espera

Mudam o cenário 11 e o FR-016 da [spec](./spec.md): enquanto "Salvar" espera, os campos ficam desabilitados, e numa recusa o foco volta para onde estava. O motivo, as decisões e as tarefas estão no [plan da 001](../001-categorias/plan.md) ("o nome vazio e a espera nos diálogos"), porque a mudança é a mesma em todos os diálogos de criar e editar.

## Alteração de 2026-12-28: o foco no diálogo de excluir as selecionadas

Mudam o cenário 30 e o FR-041 da [spec](./spec.md): enquanto a exclusão espera, o foco do teclado fica em "Excluir", e continua nele depois de uma falha. O motivo, as decisões e as tarefas estão no [plan da 001](../001-categorias/plan.md) ("o foco nos diálogos de excluir").

## Alteração de 2026-12-28: tentar restaurar de novo

Mudam os cenários 42 e 43 e o FR-021 da [spec](./spec.md): "Desfazer" que fica sem resposta, ou com um erro da API, oferece "Tentar de novo". O motivo, as decisões e as tarefas estão no [plan da 001](../001-categorias/plan.md) ("tentar restaurar de novo e o foco ao fechar uma mensagem").

## Alteração de 2026-12-28: o nome do item nas mensagens e as listas do diálogo

R71 do `ROADMAP.md`, com o nome do item, que o teste de uso do R61 pediu. Na [spec](./spec.md), mudam os cenários 11, 14, 38 e 43, dois casos-limite, o FR-016, o FR-018, o FR-020, o FR-021, o FR-031 e o SC-010, e entram o cenário 44 e o FR-053. Mudam também a [001](../001-categorias/spec.md) (cenários 6, 18 e 21, FR-013, FR-032 e FR-040, e o FR-042, novo), a [004](../004-contas/spec.md) (cenário 6, FR-004 e FR-014) e a [006](../006-importacao-de-transacoes/spec.md) (cenário 23, o caso-limite das listas, FR-038 e FR-043, e o FR-073, novo).

**Motivo**: o item excluído só existe na mensagem, e ela não dizia qual era: com duas exclusões seguidas, ou em outra tela, não dava para saber o que "Desfazer" traria de volta. E, com a categoria escolhida excluída em outra aba, "Salvar" era recusado, mas a lista continuava com ela, escolhida. Fechar e reabrir o diálogo não resolvia, só "Recarregar" (medido).

**Aprovação**: spec e plan aprovados pelo usuário em 2026-12-28, com o corte em 40 caracteres, a recarga da página inteira no 404, o campo vazio, a importação de fora e os testes de hoje que mudam.

### Conferência com as regras

- F1: quem busca são as páginas, e os diálogos continuam sem HTTP. O que serve a mais de uma feature fica em `shared/`. F4: nenhum componente próprio.
- Contrato: nada muda na API. Segurança: a mensagem mostra como texto só o que a lista já mostra. Dependência nova: nenhuma.
- Performance: a página se recarrega só numa recusa 404, uma vez por recusa, com os mesmos pedidos do "Recarregar".

### Mudanças

- **`shared/quoted-name/`** (novo): o nome entre aspas, cortado em 40 caracteres. Usado pelas quatro páginas e por `row-deletion.ts`.
- **`shared/dialog-choices/`** (novo): `lastLoaded`, a lista como carregou por último, para uma busca que falha não esvaziar o diálogo; e `dropMissingChoice`, que esvazia a escolha que saiu da lista e mostra o erro do campo.
- **`row-saving.ts`**: a opção `missing`, chamada quando `save` recebe um 404 com a página ainda aberta. Transações e Layouts se recarregam nela. E, numa recusa, `restore` mostra a frase com o nome do item, seguida do motivo.
- **`TransactionForm` e `LayoutDialog`**: `accounts` e `categories` passam de listas a signals. A importação passa os dela, que não buscam nada enquanto o diálogo está aberto.
- **`row-deletion.ts`**: no 400, o motivo da API seguido de "Nada foi excluído nem movido.".

### Decisões

- **O nome só nas mensagens de excluir e restaurar**, também quando a restauração é recusada: nelas o item já saiu da tela. Em "Transação salva.", ele está à vista, e, na exclusão com transações, o diálogo acabou de dizê-lo.
- **40 caracteres.** A descrição pode ter 255, e a mensagem inteira tomaria a tela. Conferido numa janela de 561 px: a mensagem de excluir, com o nome cortado, cabe numa linha.
- **O 404 recarrega a página inteira, e não só as duas listas.** As outras recusas falam do que foi digitado, e o 404 diz que a tela está desatualizada, como já é ao excluir com transações (001, FR-032). Só com as listas novas, as linhas da categoria excluída ficariam sem etiqueta atrás do diálogo, e uma transação que já não existe continuaria na lista.
- **O campo fica vazio, em vez de passar à primeira opção**, para ninguém salvar numa categoria que não escolheu. O foco não se move, porque a recarga termina depois da recusa, e a pessoa pode já estar em outro campo.
- **A lista com que o diálogo abriu não esvazia nada.** Ela pode ser mais antiga que a transação editada, com uma categoria criada depois; hoje "Salvar" funciona nesse caso, e continua funcionando.
- **A importação fica de fora.** As listas dela são as da Conferência, e atualizá-las ali poderia mudar o que a pessoa já escolheu, como decidido no R58.

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `quoted-name.spec.ts` | o nome inteiro até 40 caracteres, o corte, sem espaço antes das reticências e sem partir um emoji (001, FR-042) |
| `dialog-choices.spec.ts` | a última lista numa busca que falha; a escolha que sai, a que sai durante a espera, a que fica, a que a primeira lista não tinha e a vazia (FR-053) |
| `row-saving.spec.ts` | `missing` só no 404 e só com a página aberta; a recusa da restauração, com e sem motivo (001, FR-040) |
| `transaction-form.spec.ts`, `layout-dialog.spec.ts` | o campo vazio com o erro e sem envio, ou "Nenhuma", e o resto intacto (cenário 44, 006 FR-073) |
| `transactions-page.spec.ts`, `layouts-page.spec.ts` | o 404 recarrega a página e muda as opções do diálogo; a busca que falha mantém as opções; em transações, as outras recusas não buscam nada |
| `row-deletion.spec.ts` | a recusa do destino, com e sem motivo (001, FR-032) |

**Testes de hoje que mudam de expectativa**:

- os que fixam as mensagens de excluir e restaurar, nas quatro páginas e em `row-deletion.spec.ts`, passam a exigir o nome;
- a recusa do "Desfazer", nas quatro páginas e em `row-saving.spec.ts`, passa a exigir a frase com o nome antes do motivo; e a do destino, em `row-deletion.spec.ts`, a frase completa;
- em `transactions-page.spec.ts`, "should show the API error detail and not reload when saving fails" usava um 404, que agora recarrega: passa a usar um 400, e o 404 ganha testes próprios;
- os que conferem os dados entregues aos diálogos, nas páginas de transações, de layouts e da importação, leem as listas dos signals. Em três de transações, o conteúdo das listas passa a ser conferido por um teste novo.

**Prova numa cópia do front**: a suíte completa passa com 1.909 testes (hoje são 1.884), com lint e build limpos (inicial de 666,61 kB, igual). Sem o comportamento novo, só com os nomes e os tipos, falham os testes das regras novas e os que mudam de expectativa pela mensagem; os que protegem o que já funciona passam. No navegador: a categoria excluída em outra aba, com a nova escolha salva em seguida; a mesma coisa ao editar, com a linha corrigida atrás do diálogo; a transação que já não existia, que sai da lista; a conta de um layout; o destino que não existe; o "Desfazer" recusado; e o nome nas mensagens, inclusive cortado.

**Revisão final** (`reviewer`, 2026-12-28): aprovada, com um achado médio e três baixos, corrigidos depois sem uma nova rodada: a regra do 404 larga demais no `design.md`, dois casos sem teste (a busca que falha em "Editar layout" e a lista que chega durante a espera) e a numeração das tarefas na 001. Com os dois testes, a suíte tem 1.911.

### Riscos

- **Quem salva de novo antes de a recarga terminar** recebe a mesma recusa, e a página se recarrega outra vez.
- **Limites aceitos**, apontados pelo `scenario-finder`:
  - itens com o mesmo nome, ou com os mesmos 39 primeiros caracteres, não se distinguem na mensagem;
  - em "Editar layout", o padrão que sumiu passa a "Nenhuma" sem erro no campo. No teste de uso, o `end-user` disse que não notaria. Resolvido depois, com um texto no campo: ver o [plan da 006](../006-importacao-de-transacoes/plan.md) ("o padrão que sai do layout sem a pessoa ver");
  - ao editar uma transação que já não existe, o diálogo continua aberto, e "Salvar" é recusado de novo até a pessoa o fechar;
  - se a recarga falhar, a página mostra o seu erro atrás do diálogo, como em "Recarregar".

### Tarefas

- [X] T061 Testes, vistos falhar: `quoted-name`, `dialog-choices`, `row-saving`, `row-deletion`, os dois diálogos e as páginas.
- [X] T062 Código: os dois arquivos novos de `shared/`, `row-saving.ts`, `row-deletion.ts`, os dois diálogos e as cinco páginas.
- [X] T063 Suíte completa, lint, build e Prettier.
- [X] T064 Teste de uso no `compose.uso.yaml`: excluir e desfazer nas quatro listas, uma categoria e uma conta excluídas em outra aba com o diálogo aberto, e o destino que não existe mais.
- [X] T065 Documentos: `docs/design.md` ("Mensagens" e "Diálogos"), as skills `scaffold-feature` e `write-front-tests`, `ROADMAP.md` e `CHANGELOG.md`.
- [X] T066 Revisão final do `reviewer`.
