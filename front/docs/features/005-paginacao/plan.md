# Plano: Paginação de listas

**Spec**: [spec.md](./spec.md) · **Back**: [005-paginacao-e-ordenacao](../../../../back/docs/features/005-paginacao-e-ordenacao/plan.md), commit `5bdaafa`

Este plano entrega só as peças genéricas, em `src/app/shared/paging/`. A adoção por cada página (service, página, tabela) fica no plano da feature dela, que depende destas peças. Nenhuma tarefa daqui cita uma lista.

## Conferência com as regras

- **Organização (F1)**: tudo o que é genérico fica em `shared/paging/`, que serve a mais de uma feature. A chamada HTTP da lista completa é uma função que o service de cada feature chama; assim, URL e parâmetros continuam nos `services/`.
- **Contrato (F2 e IV)**: o front consome o contrato comum `back/docs/features/005-paginacao-e-ordenacao/contracts/listing.yaml` 1.0.0: os parâmetros `page` e `pageSize` e o schema `PagedList` (`{ items, total }`). O tipo `PagedList<T>` o espelha, sem campos supostos. Nenhuma mudança no back.
- **Rotas (F2)**: nenhuma rota nova nem renomeada. Entram os parâmetros opcionais `page` e `pageSize` no endereço das páginas que adotarem o padrão. Sem eles, cada rota se comporta como hoje, então os links salvos continuam válidos.
- **Banco (F3)**: nenhuma migration. O front depende do envelope do back (`5bdaafa`), que não tem migration. Sem a mudança do back, ou depois de revertê-la, as listas do front não funcionam. Isso é inevitável, porque o envelope é incompatível com a lista simples. Os dois saem juntos na mesma branch, como na 004.
- **Material (F4)**: `MatPaginator` com `showFirstLastButtons` e um `MatPaginatorIntl` em português, no padrão de `shared/datepicker-intl`. O código próprio se limita a ler e escrever o endereço e a percorrer as páginas.
- **Segurança (II)**: nenhum `innerHTML` nem `bypassSecurityTrust*`. `page` e `pageSize` vêm do endereço, são validados como inteiros nas faixas da spec e vão à API por `HttpParams`.
- **Performance (III)**:
  - o paginador pede só a página em uso (SC-001 e SC-002);
  - a lista completa usa 100 por página, o máximo da API (SC-003);
  - a igualdade rasa (`shallowEqual`) evita consulta repetida (FR-010);
  - o `MatPaginatorModule` entra só nos chunks das rotas que o usam.
- **Dependência nova**: nenhuma.

## Mudanças

- **`shared/paging/paged-list.ts`**: os tipos `PagedList<T>` (`items`, `total`) e `PageRequest` (`page`, a partir de 1, e `pageSize`), mais as constantes: tamanho padrão 10, opções 10/25/50/100 e máximo 100 da API.
- **`shared/paging/url-paging.ts`**: `urlPaging(resetOn)`, chamada no contexto de injeção da página. Ela devolve:
  - `request`, um signal `PageRequest` com igualdade rasa (FR-010). Ele lê o endereço de `ActivatedRoute.queryParamMap` (o snapshot no início, como `transactions-page.ts:57`, e depois as mudanças), com os inválidos trocados pelo padrão (FR-003 e FR-004). Ele é um `linkedSignal` de duas fontes:
    - `resetOn`: quando os filtros ou a ordenação mudam, volta à página 1 com o mesmo tamanho (FR-006). A atualização é síncrona, e o `httpResource` vê filtros e página novos juntos, numa só consulta (SC-001);
    - o endereço: um link para a mesma rota com o componente reaproveitado (por exemplo, o item do menu em `/transactions?page=2`) passa a mostrar a página do novo endereço, que é a 1 quando ele não tem `page`;
  - `change(PageEvent)`, para o evento do paginador (FR-005 e FR-010);
  - `watch(resource)`, que guarda o último `total` para o paginador durante a carga (FR-009) e vai para a última página quando a em uso fica além dela (FR-007). Ele lê o recurso por `hasValue()` e `status()`, porque `value()` lança no erro. A correção do FR-007 só olha uma resposta resolvida da requisição atual (`items` vazio com `total` > 0), nunca o total guardado. Assim, trocar o tamanho durante a carga não gera um redirecionamento errado nem uma consulta a mais.

  Um `effect` escreve `page` e `pageSize` no endereço. Ele usa `navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true })`, com `null` para os valores padrão, e só navega quando o endereço difere (FR-003 e FR-004).
- **`shared/paging/fetch-all-pages.ts`**: `fetchAllPages<T>(http, url, params)` pede a página 1 com `pageSize=100`, lê o `total` e pede as páginas restantes em paralelo (`forkJoin`). Depois concatena os `items` na ordem das páginas. Sem páginas restantes (total ≤ 100), devolve a primeira página direto, sem `forkJoin([])`, que completaria sem emitir. Um erro de qualquer página vira erro do todo (FR-011, FR-012 e SC-003).
- **`shared/paging/list-paginator/`**: o componente `app-list-paginator`. Ele envolve o `mat-paginator` com as opções 10/25/50/100, os botões de primeira e última página e o `MatPaginatorIntl` em português, e recebe `request` e `total`. Ele é usado no lugar do markup repetido nas três páginas.
- **`shared/paging/pt-br-paginator-intl.ts`**: os rótulos "Itens por página", "Primeira página", "Página anterior", "Próxima página", "Última página" e o intervalo "<primeiro> – <último> de <total>".
- **`docs/design.md`**: o paginador como padrão das listas: fica fixo abaixo das linhas, que rolam sozinhas, com 10 itens por padrão e a página no endereço.

## Decisões

- **Páginas da lista completa em paralelo depois da primeira**: a primeira resposta dá o `total`, e as demais saem de uma vez. O tempo fica em duas idas à API, qualquer que seja N. Em sequência, seriam ⌈N/100⌉ idas, sem ganho, porque a quantidade de consultas é a mesma (SC-003). Não há teto para N: a carga cresce com os dados do usuário, e uma lista com dezenas de milhares de categorias ou contas foge do uso pessoal.
- **`linkedSignal` em vez de um `effect` que volta à página 1**: um `effect` agiria depois do `httpResource` ver os filtros novos com a página antiga, o que custaria uma consulta a mais (SC-001).
- **O endereço é escrito por um `effect`, e não a cada `change`**: assim a volta à página 1 (FR-006) e a correção da última página (FR-007) também chegam ao endereço, num só lugar.
- **Componente `app-list-paginator` em `shared/`**: as opções, o `MatPaginatorIntl` e a conversão entre `pageIndex` (de 0) e `page` (de 1) seriam repetidos em cada página. O componente só envolve o do Material (F4).
- **Filtros iniciais antes do `urlPaging`**: a página cria os signals de filtro e ordenação com os valores do endereço antes de chamar `urlPaging`. Assim, a primeira leitura de `resetOn` já é a definitiva e não apaga o `page` inicial.
- **O endereço como fonte também depois do início**: hoje os filtros são lidos só ao abrir. A página, porém, é escrita no endereço, e por isso precisa acompanhá-lo para não mostrar uma página diferente da do endereço.
- **`total` guardado à parte**: o `httpResource` perde o valor quando os parâmetros mudam. Sem guardar o total, o paginador sumiria a cada troca de página (FR-009).

## Testes previstos

Um `*.spec.ts` ao lado de cada arquivo novo, com o `HttpTestingController` e o `provideRouter([])` das páginas.

- **`url-paging.spec.ts`**:
  - padrão sem parâmetros;
  - leitura de `?page=3&pageSize=25`;
  - valores inválidos (`abc`, `0`, `-1`, `1.5`, `2147483648`, `pageSize=20`) trocados pelo padrão, com o endereço corrigido;
  - endereço com os padrões omitidos e os outros parâmetros mantidos, sem entrada no histórico (`replaceUrl`);
  - `resetOn` voltando à página 1 com o tamanho mantido, e na mesma atualização (uma só consulta) estando na página 3;
  - `resetOn` com valor inicial não apagando o `?page=2` do endereço;
  - um endereço novo na mesma rota (sem `page`, ou com outro `page`) mudando a página;
  - `change` do cenário 3 (página 3 de 10 → tamanho 25): `request` igual a `{ page: 1, pageSize: 25 }` e endereço só com `pageSize=25`;
  - `change` com a mesma página sem notificar;
  - `watch`: total mantido durante a carga, total zerado no erro, ida à última página e nenhuma correção com o total antigo durante a carga;
  - sem correção quando a lista está vazia.
- **`fetch-all-pages.spec.ts`**:
  - com até 100 itens, uma consulta só, com `page=1&pageSize=100`;
  - com 250 itens, três consultas, com os itens na ordem das páginas;
  - os parâmetros de quem chama mantidos;
  - a falha da página 1 e a de uma página seguinte, cada uma virando erro.
- **`list-paginator.spec.ts`**: as opções 10/25/50/100, o intervalo "11 – 20 de 60", os nomes acessíveis em português, a emissão de `PageEvent` e a conversão de índice.
- **`pt-br-paginator-intl.spec.ts`**: os rótulos e o intervalo, incluindo "0 de 0" e a última página parcial ("51 – 60 de 60").

## Riscos

- **Mudança incompatível do back**: até cada página adotar o padrão (planos da 001, da 002 e da 004), as listas do front ficam quebradas. Por isso esta feature e as adoções saem juntas, no mesmo commit.
- **Lista que muda entre consultas**: durante a lista completa, ou entre duas páginas, outra janela pode mudar a lista e fazer um item repetir-se ou faltar até "Recarregar". Isso está aceito na spec (casos-limite).
- **Layout**: o jsdom não mede layout, então o paginador fixo abaixo das linhas é conferido à mão.
- **Endereço e filtro mudando juntos**: se um filtro mudar na mesma atualização em que o endereço muda de fora, o endereço vence e a página não volta à 1 (comentário em `url-paging.ts`). O caso é raro e não tem teste.
- **Páginas da lista completa sem limite de concorrência**: `forkJoin` pede todas as páginas restantes de uma vez. Isso é aceito pela decisão acima, sem teto para N.

## Tarefas

- [X] T001 [P] Testes: `pt-br-paginator-intl.spec.ts`. Implementar: `shared/paging/pt-br-paginator-intl.ts` e `paged-list.ts`.
- [X] T002 [P] Testes: `fetch-all-pages.spec.ts`. Implementar: `shared/paging/fetch-all-pages.ts`.
- [X] T003 Testes: `url-paging.spec.ts`. Implementar: `shared/paging/url-paging.ts`.
- [X] T004 Testes: `list-paginator.spec.ts`. Implementar: `shared/paging/list-paginator/`.
- [X] T005 Atualizar `docs/design.md` com o padrão do paginador.
- [X] T006 Verificação: suíte, lint e build pelo compose do front, depois das adoções nos planos da 001, da 002 e da 004. À mão, com a API no ar: o paginador fixo abaixo das linhas em 1366×768; a troca de página e de tamanho com o endereço; "Voltar" do navegador; `?page=99`; o item do menu estando na página 2; e, na aba Rede, uma consulta por troca.

## Verificação

De dentro de `front/`, pelo compose: `npx ng test --watch=false`, `npm run lint` e `npm run build`, sem estouro de budget.

## Execução

- **TDD**:
  - Nas T002 a T004 e nas adoções, os testes rodaram vermelhos antes do código, por compilação: os módulos e a assinatura `list(…, page)` ainda não existiam.
  - A T001 (intl e tipos) foi escrita junto com o código.
  - Depois, o código foi quebrado de propósito e os testes pegaram cada quebra:
    - em `url-paging.ts`: sem `equal` (9 falhas), sem a volta à página 1 (1), sem zerar o total no erro (1), sem seguir o endereço (7);
    - nas adoções: sem o `watch` nas categorias (3), sem os filtros no `resetOn` das transações (1), sem a ordem por nome no `listAll` das contas (1).
- **Adaptação dos testes existentes**:
  - As respostas das listas passaram a ser `{ items, total }`, e os parâmetros esperados ganharam `&page=1&pageSize=10`.
  - As categorias e as contas da página de transações passaram a ser pedidas com `orderBy=name&asc=true&page=1&pageSize=100`.
  - O spec da página de transações trocou o `ActivatedRoute` falso pela navegação real (`create()` ficou assíncrono), porque a página agora acompanha o endereço.
  - O teste de layout da página de transações passou a conferir que só `.rows` rola e que o paginador fica fora dela (FR-001).
  - Nenhum teste foi removido nem enfraquecido.
- **Revisão final**: aprovada, só com LOW. A corrida de voltar de página antes de o endereço anterior chegar foi corrigida: o effect compara com o último endereço pedido. Ela tem o teste `should keep going back to the first page before the address of the second lands`, que falha sem a correção. Os outros dois LOW estão em Riscos.
- **`categories-table.scss`**: o `prettier --write` corrigiu a formatação que a 004 registrou como pendente; não há mudança de estilo.
- **T006 (verificação)**:
  - `ng test`: 542 testes em 41 arquivos (541 antes da correção da revisão).
  - `npm run lint` e `prettier --check` passaram.
  - `npm run build`: Initial total de 634,49 kB, sem aviso de budget; `transactions-page` de 45,32 kB, `accounts-page` de 16,39 kB e `categories-page` de 15,15 kB.
  - Conferência à mão com a API no ar, feita pelo usuário em 2026-11-19: paginador fixo em 1366×768, página e tamanho no endereço, "Voltar", `?page=99`, item do menu na página 2 e uma consulta por troca na aba Rede, tudo ok.

## Alteração de 2026-12-18: rolagem infinita, seleção e ordenação por coluna

**Spec**: FR-014 a FR-031 e SC-005 a SC-008 (e as notas de adoção: FR-026 e SC-012 da [001](../001-categorias/spec.md), FR-035 e SC-010 da [002](../002-transacoes/spec.md), FR-019 e SC-010 da [004](../004-contas/spec.md)) · **Back**: ordenação por conta ([002, alteração de 2026-12-18](../../../../back/docs/features/002-transacoes/plan.md)), commit `19886e8`, contrato 3.1.0

Este plano entrega as peças comuns e as três adoções: as listas mudam juntas, e um plano só evita repetir as mesmas tarefas em três arquivos. Os planos da 001, da 002 e da 004 apontam para cá.

### Conferência com as regras

- **Organização (F1)**: as peças comuns ficam em `shared/paging/`, ao lado das da 005. A consulta de uma página continua no service de cada feature, que passa a devolver um `Observable` para a peça comum (`fetch`). As tabelas continuam de apresentação: recebem a lista e a seleção, leem os signals delas e chamam os métodos delas, sem HTTP.
- **Contrato (F2 e IV)**: só o que o back já oferece: `page`, `pageSize`, `orderBy` e `asc` (contrato comum da 005 do back) e `orderBy=accountName` (transações 3.1.0, já entregue em `19886e8`). `PagedList<T>` não muda.
- **Rotas (F2)**: nenhuma rota nova ou renomeada. `page` e `pageSize` deixam de valer nas três páginas: um endereço salvo com eles abre a lista do início e os perde (FR-020). Os demais parâmetros (`categoryId`, `accountId`, `month`) continuam valendo.
- **Banco (F3)**: nenhuma migration; a ordenação por conta não tem migration no back.
- **Material (F4)**: `MatSort` e `mat-sort-header` (com `matSortDisableClear` e `start`), `MatCheckbox` (com `indeterminate`), `sticky` do `matHeaderRowDef`, `MatProgressSpinner`, `MatButton` e `MatTooltip`. O código próprio é o que o Material não tem: o estado da rolagem infinita e da seleção, e o aviso de fim das linhas por `IntersectionObserver`.
- **Segurança (II)**: nenhum `innerHTML` nem `bypassSecurityTrust*`. Os textos dos nomes acessíveis vêm de interpolação.
- **Performance (III)**:
  - lotes de 50 e recarga em páginas de 100, o máximo da API (SC-005 e SC-006);
  - a seleção é só estado local, sem consulta (SC-007);
  - SC-008 medido à mão com 1.000 linhas;
  - `MatSortModule` e `MatCheckboxModule` só nos chunks das três rotas, e o `MatPaginatorModule` sai deles;
  - budgets de estilo por componente respeitados.
- **Dependência nova**: nenhuma.

### Mudanças

- **`shared/paging/infinite-list.ts`**: `infiniteList({ query, fetch, onReloaded })`, chamada no contexto de injeção da página. `query` lê os filtros e a ordem; `fetch(query, page)` é a consulta do service. Ela devolve:
  - os signals `items`, `total` (o da última resposta, mantido numa recarga), `firstLoading`, `error` (da primeira carga ou da recarga), `loadingMore`, `moreError` e `done`;
  - os métodos `loadMore()`, `retryMore()` e `reload()`.

  O comportamento:
  - Ela pede os lotes com `pageSize=50` (FR-014). A lista termina quando um lote chega com menos de 50 itens ou quando os itens alcançam o `total`.
  - Um item que já está carregado não entra de novo (FR-019).
  - `reload()` pede as páginas 1 a ⌈K/100⌉ com `pageSize=100`, em paralelo. Como 100 é múltiplo de 50, elas trazem pelo menos os K itens carregados (FR-018 e SC-006). Uma falha de qualquer página vira o `error` da lista. No sucesso, `onReloaded(items)` avisa a seleção.
  - Uma mudança de `query`, uma recarga e um lote seguinte saem por um só fluxo com `switchMap`. Assim, a resposta de uma versão anterior é descartada (a requisição é cancelada), e nenhum lote seguinte sai durante uma carga ou recarga (FR-015). A mudança de `query` volta ao primeiro lote numa consulta (FR-017).
  - `moreError` bloqueia `loadMore()` até `retryMore()` ou `reload()` (FR-016).
  - Ao ser criada, ela tira `page` e `pageSize` do endereço com `replaceUrl`, mantendo os outros parâmetros (FR-020).
  - Ela substitui `httpResource`, `urlPaging` e `reloadWhenIdle` nas três páginas. O `reload()` não se perde durante uma carga, porque entra no mesmo fluxo.
- **`shared/paging/list-selection.ts`**: `listSelection(resetOn)`, um `linkedSignal` que volta ao vazio quando `resetOn` (filtros e ordem) muda, na mesma atualização (FR-025). O estado tem dois modos:
  - `some`, com os ids marcados;
  - `all`, com os ids desmarcados.

  O que ela oferece:
  - `isSelected(id)`, `toggle(id)` e `count(total)`;
  - `header(loadedIds, total)`, que devolve `checked`, `indeterminate` e o rótulo do próximo clique (FR-023);
  - `toggleAll(loadedIds, total)`, com a regra do FR-023;
  - `keep(ids)`, que a recarga chama: no modo `some`, mantém só os ids que voltaram; no `all`, tira das exceções os que sumiram (FR-024 e FR-025).

  No modo `all`, as linhas que chegam depois ficam marcadas sem que nada as registre (FR-024).
- **`shared/paging/list-more/`**: o componente `app-list-more`, posto depois da tabela, dentro da área que rola. Ele recebe a lista, o elemento que rola e o nome dos itens ("transações"). Ele tem:
  - um elemento sentinela observado por `IntersectionObserver` (raiz na área que rola, com margem), que chama `loadMore()` quando está à vista e a lista pode carregar mais. Isso vale também quando a janela é alta ou cresce (FR-014);
  - o indicador do lote seguinte (FR-015);
  - "Não foi possível carregar mais <itens>." e "Tentar de novo" (FR-016);
  - a volta da rolagem ao topo quando a `query` muda (FR-017).
- **`shared/paging/list-counter/`**: o componente `app-list-counter`, com `total`, `selected` e os nomes no singular e no plural. Ele mostra "120 transações · 3 selecionadas" ou "1 transação" e some quando não há total (FR-021).
- **`shared/paging/testing/fake-intersection-observer.ts`**: o jsdom não tem `IntersectionObserver`. O fake permite dizer nos testes se o sentinela está à vista.
- **Services** (`categories.service.ts`, `accounts.service.ts`, `transactions.service.ts`): `list(filters, sort, page)` passa a fazer a consulta e a devolver `Observable<PagedList<T>>`, em vez da requisição para `httpResource`; os parâmetros não mudam.
- **Tabelas** (`categories-table`, `accounts-table`, `transactions-table`):
  - a coluna `select` vem primeiro, com o checkbox do cabeçalho (estado, nome acessível e dica do FR-023) e o de cada linha, com o nome da spec de cada lista;
  - `matSort`, com `matSortDisableClear` e o `sort` como `model`. Cada coluna ordenável tem `mat-sort-header="<campo da API>"`, `start="desc"` nas de número e data e `sortActionDescription="Ordenar por <coluna>"` (FR-027 e FR-028). Em transações, "Categoria" usa `categoryName` e "Conta" usa `accountName`;
  - o cabeçalho fica fixo (`sticky: true`), com o fundo da tabela, como em `reports/components/transactions-list/transactions-list.scss` (FR-030);
  - os estados de carregando, vazio e erro continuam na linha `*matNoDataRow`.
- **Páginas** (`categories-page`, `accounts-page`, `transactions-page`):
  - saem o botão de filtros e `filtersVisible`, e os filtros ficam sempre no card (FR-029);
  - sai o `app-sort-menu`;
  - saem `httpResource`, `urlPaging`, `reloadWhenIdle` e `app-list-paginator`;
  - entram `infiniteList`, `listSelection`, `app-list-more` e `app-list-counter`;
  - `reload()` e o salvamento chamam o `reload()` da lista.
- **`shared/sort-menu/`**: sai, junto com o `sort-menu.spec.ts`, porque nenhuma página o usa mais.
- **`docs/design.md`**: em "Layout", as listas com rolagem infinita (lotes, contador, cabeçalho fixo, ordenação por coluna e seleção), com o paginador restrito aos layouts e à prévia da importação; os filtros sempre à vista.

### Decisões

- **Estado próprio com `switchMap` em vez de `httpResource`**: o `httpResource` guarda uma resposta por vez. Juntar lotes, recarregar K itens e descartar respostas antigas pede um fluxo que cancele o anterior. A consulta continua vindo do service (F1).
- **Recarga em páginas de 100**: com lotes de 50, as páginas de 100 cobrem os lotes carregados com metade das consultas (SC-006). Pode vir até um lote a mais, sem dano.
- **`IntersectionObserver` com um sentinela, em vez de ouvir a rolagem**: o navegador avisa só quando o fim das linhas entra na área, inclusive numa janela alta ou depois de crescer, sem cálculo a cada rolagem.
- **`listSelection` com `linkedSignal`**: limpa a seleção na mesma atualização em que os filtros mudam, como a volta à página 1 do `urlPaging`.
- **Seleção por modo (`some`/`all`) e exceções**: "todas" vale para as linhas não carregadas sem buscar os ids delas (SC-007).
- **A coluna de seleção em cada tabela, e não num componente comum**: a `mat-table` só aceita colunas declaradas no próprio template sem código extra; são cerca de 15 linhas por tabela.
- **Um plano para as peças e as três adoções**, diferente da 005 original: as adoções são iguais e saem juntas.

### Testes previstos

Um `*.spec.ts` ao lado de cada arquivo novo ou alterado, nos modelos da skill `write-front-tests`.

- **`infinite-list.spec.ts`** (com um `fetch` falso, sem HTTP):
  - primeiro lote com `pageSize=50`;
  - `loadMore` pede o lote seguinte, e uma segunda chamada durante a carga não pede de novo;
  - fim por lote curto e por total alcançado;
  - item repetido não entra;
  - erro do lote, que mantém os itens, bloqueia `loadMore` e é resolvido por `retryMore`;
  - mudança de `query` numa só consulta, descartando a resposta anterior;
  - `reload` com K=150 em duas consultas de 100, mantendo os itens à vista até chegar, e erro de uma delas virando erro da lista;
  - `loadMore` ignorado durante a recarga;
  - total da última resposta;
  - `page` e `pageSize` retirados do endereço com `replaceUrl`, sem perder `categoryId`.
- **`list-selection.spec.ts`**: os cenários 7 a 11 (estados e rótulos do cabeçalho), o modo `all` com uma desmarcada, `keep` nos dois modos e o reset ao mudar `resetOn`.
- **`list-more.spec.ts`**: o sentinela à vista chama `loadMore`, e de novo depois de um lote se continuar à vista; o indicador; o erro com "Tentar de novo"; nada pedido com o erro à vista; a rolagem no topo ao mudar a `query`.
- **`list-counter.spec.ts`**: plural, singular, "· 1 selecionada" e oculto sem total.
- **Services**: a consulta com os parâmetros de hoje, agora pelo `HttpTestingController`, e `orderBy=accountName` nas transações.
- **Tabelas**:
  - os checkboxes (nomes acessíveis, estado, clique);
  - os cabeçalhos ordenáveis (`aria-sort`, a primeira direção por coluna, a inversão, nenhum terceiro estado, as colunas não ordenáveis, `sortActionDescription`);
  - o cabeçalho `sticky`.
- **Páginas**:
  - abrir com 50 por lote;
  - um filtro ou um cabeçalho volta ao primeiro lote numa consulta e limpa a seleção (o "Mês" das contas também);
  - salvar e excluir recarregam K itens e mantêm a seleção;
  - os filtros à vista sem botão;
  - o contador;
  - o endereço sem `page` e `pageSize`.

  Os testes de comportamentos que a spec tirou dessas três páginas (botão de filtros, menu de ordenação, paginador, `page` e `pageSize`) dão lugar aos do comportamento novo, e nenhum teste de comportamento que continua valendo é removido nem enfraquecido.

### Riscos

- **Muitas linhas**: sem virtualização, a tabela cresce a cada lote. O SC-008 mede 1.000 linhas, e acima disso não há meta. Se a medição falhar, a virtualização vira uma mudança própria.
- **Layout no jsdom**: o cabeçalho fixo, a rolagem e o sentinela à vista não são medidos pelo jsdom. Eles são conferidos no teste de uso e à mão, em 1366×768.
- **Barra de "Restaurando" e cabeçalho fixo**: os dois ficam no topo da área que rola. A barra fica por cima, com `z-index`, e cobre a borda superior do cabeçalho enquanto aparece.
- **Testes das páginas**: a troca do `httpResource` pelo fluxo próprio muda a forma de esperar as respostas nos specs das três páginas, que são grandes (de 500 a 1.200 linhas). Por isso, cada adoção é um lote.

### Tarefas

#### Lote 1: peças comuns (`shared/paging/`)

- [X] T007 Testes: `infinite-list.spec.ts` (FR-014 a FR-020, SC-005, SC-006) e o fake do `IntersectionObserver`
- [X] T008 Implementar: `shared/paging/infinite-list.ts`
- [X] T009 [P] Testes: `list-selection.spec.ts` (FR-023 a FR-026, SC-007). Implementar: `shared/paging/list-selection.ts`
- [X] T010 [P] Testes: `list-more.spec.ts` (FR-014 a FR-017). Implementar: `shared/paging/list-more/`
- [X] T011 [P] Testes: `list-counter.spec.ts` (FR-021). Implementar: `shared/paging/list-counter/`
- [X] T012 Suíte, lint e build verdes

#### Lote 2: categorias

- [X] T013 Testes: `categories.service.spec.ts`, `categories-table.spec.ts` e `categories-page.spec.ts` (FR-022, FR-027 a FR-030 da 005; FR-026 e SC-012 da 001)
- [X] T014 Implementar: o service, a tabela e a página de categorias
- [X] T015 Suíte, lint e build verdes

#### Lote 3: contas

- [X] T016 Testes: `accounts.service.spec.ts`, `accounts-table.spec.ts` e `accounts-page.spec.ts`, com o "Mês" como filtro (FR-019 e SC-010 da 004)
- [X] T017 Implementar: o service, a tabela e a página de contas
- [X] T018 Suíte, lint e build verdes

#### Lote 4: transações

- [X] T019 Testes: `transactions.service.spec.ts` (com `orderBy=accountName`), `transactions-table.spec.ts` e `transactions-page.spec.ts`, com os parâmetros do endereço mantidos e as listas completas de categorias e contas buscadas só ao abrir e em "Recarregar" (FR-035 e SC-010 da 002)
- [X] T020 Implementar: o service, a tabela e a página de transações
- [X] T021 Remover `shared/sort-menu/`, já sem uso, e o seu spec
- [X] T022 Suíte, lint e build verdes

#### Depois dos lotes (agente principal)

- [X] T023 Atualizar `docs/design.md` (obrigatória): as listas com rolagem infinita, a seleção, a ordenação por coluna, o cabeçalho fixo, o contador e os filtros à vista; o paginador só nos layouts e na prévia da importação
- [X] T024 Verificação: suíte, lint e build pelo compose; SC-008 medido à mão com 1.000 transações (criadas pelo lote da API); o cabeçalho fixo e a janela alta em 1366×768 e numa janela maior
- [X] T025 Teste de uso com o agente `end-user` (cenários 1 a 12) e revisão final

### Execução

- **TDD:** cada lote começou pelos testes do `plan.md`, vistos falhando antes do código. Os testes do botão de filtros, do menu "Ordenar", do paginador e de `page`/`pageSize` nas três páginas deram lugar aos do comportamento novo, como aprovado no portão, e o `sort-menu.spec.ts` saiu com o componente.
- **SC-008, primeira medida:** com 1.000 transações criadas pelo lote da API, no Chromium em 1366×768 com o `ng serve`, o clique no checkbox do cabeçalho levou de 240 a 360 ms. Quase todo esse tempo foi gasto em estilo, layout e nas animações dos 1.000 checkboxes.
- **Correção:** `content-visibility: auto` nos checkboxes da coluna de seleção das três tabelas (`*-table.scss`). Assim o navegador pula os checkboxes que estão fora da tela. A evidência é a medida antes e depois, porque o jsdom não calcula estilo nem layout.
- **SC-008, medida final:** com 1.000 linhas em cada lista, o quadro mais longo de um clique numa linha ou no cabeçalho ficou entre 50 e 89 ms. Depois de uma exclusão, a lista voltou entre 359 e 426 ms. As 1.000 categorias e contas da medição foram apagadas em seguida.
- **Rótulo do cabeçalho:** passou a escrever os números como o contador ("Selecionar todas as 1.200"). O teste `list-selection.spec.ts`, "should write the numbers of the header as the counter does", foi visto falhando antes da mudança.
- **Cabeçalho fixo e janela alta:** nas três listas, o cabeçalho fica no topo da área das linhas ao rolar. Numa janela de 1920×2600, o segundo lote foi pedido sem rolagem.
- **Suíte, lint e build:**
  - 70 arquivos e 1.338 testes; antes da alteração eram 67 e 1.119;
  - lint verde;
  - build verde, com total inicial de 658,55 kB.
- **Teste de uso:**
  - O agente `end-user` precisa do navegador do app desktop, que a sessão na nuvem não tem. Por isso o agente principal fez o teste num passo separado, com o Chromium, guiado só pelo que a tela mostra (papéis e textos).
  - Passaram os cenários 1 a 12 e os casos-limite da lista vazia, do clique fora do checkbox e do "Mês" das contas.
  - Uma transação criada acima das linhas à vista não tira essas linhas da tela: o navegador ajusta a rolagem em uma linha.
- **Revisão final:** o `reviewer` aprovou a entrega, sem achados CRITICAL nem HIGH. Os três achados LOW foram corrigidos:
  - o checkbox do cabeçalho de uma lista sem linhas passou a se chamar "Selecionar todas", com teste em `list-selection.spec.ts` visto falhando antes;
  - as asserções sobre `app-sort-menu` nos specs das páginas passaram a conferir que nenhum botão abre menu;
  - a T025 foi marcada.
- **Pendente, fora desta entrega:** o achado MEDIUM. As skills `scaffold-feature` e `write-front-tests` ainda descrevem o padrão antigo das listas.

## Alteração de 2026-12-22: ação sobre a seleção

**Spec**: FR-026 (ajustado), FR-032, SC-009

### Conferência com as regras

- Organização (F1): tudo em `shared/paging/`; as páginas de transações, categorias e contas só trocam a chamada. Contrato e rotas (F2): nada muda.
- Performance (III): nenhuma consulta nova; o contador passa a olhar as linhas carregadas, em memória, dentro do SC-008.
- Dependência nova: nenhuma.

### Mudanças

- **`list-selection.ts`**:
  - `keep(ids, whole)`: no modo de todas, a desmarcada que não está em `ids` só é esquecida com `whole` (hoje, sempre: `list-selection.ts:100`). No modo de linhas avulsas, nada muda.
  - `forget(id)`: tira uma linha excluída na página, nos dois modos. `clear()`: limpa a seleção.
  - `count(total, loadedIds)`: no modo de todas, nunca menos que as marcadas entre as carregadas. O cabeçalho usa a mesma conta.
  - `isAll()`: todas foram selecionadas pelo cabeçalho. `changes`: um signal que só muda quando a seleção muda; um `keep` ou um `forget` sem efeito mantém o estado anterior.
- **`infinite-list.ts`**: `onReloaded(items)` vira `onLoaded(items, whole)`, chamado depois de toda carga aceita: o primeiro lote (inclusive o de um `reload()` sem itens, que cai em `firstLoad`, `infinite-list.ts:141`), cada lote seguinte e a recarga. `whole` quer dizer que os itens distintos carregados alcançam o total e que todas as respostas que os compõem trouxeram o mesmo total; um lote curto sozinho não basta.
- **`fetch-all-pages.ts`**: `fetchWholeList` devolve `{ items, whole }`, com os itens sem repetição e `whole` pela mesma regra; `fetchAllPages` continua com a assinatura e o resultado de hoje.
- **Páginas** de transações, categorias e contas: `onLoaded` chama `keep`, a exclusão aceita chama `forget`, e o contador passa os ids carregados.

### Decisões

- **Esquecer uma desmarcada só com prova** (lista inteira lida ou exclusão na página): o erro possível passa a ser o contador mostrar uma a menos, e nunca uma linha poupada voltar a ser selecionada.
- **O mesmo total em todas as respostas**: mais estrito que o FR-032. Se outra janela exclui uma linha entre duas consultas, as páginas se deslocam e uma linha pode ser pulada sem que a contagem de itens acuse; o total diferente acusa.
- **O teste `should keep the unselected rows that came back, in the mode of all, and forget the others` (`list-selection.spec.ts:212`) muda**: ele fixa o comportamento que o FR-032 substitui. Vira dois casos, com a lista parcial (a desmarcada é mantida) e com a inteira (é esquecida), sem perder asserção sobre as que voltam.

### Testes previstos

| Arquivo | Testes |
| --- | --- |
| `list-selection.spec.ts` | desmarcada ausente mantida com `whole` falso e esquecida com `whole`; ela chega desmarcada ao carregar de novo (SC-009); `forget` nos dois modos; `clear` nos dois modos; `count` nunca abaixo das marcadas carregadas; `isAll`; `changes` não muda num `keep` sem efeito |
| `infinite-list.spec.ts` | `onLoaded` depois do primeiro lote, de cada lote seguinte, da recarga e da recarga depois de uma falha; `whole` falso com itens a menos que o total, inclusive num lote curto, e com totais diferentes entre as respostas; verdadeiro ao alcançá-lo. Os testes de `onReloaded` passam ao nome novo, sem perder asserção |
| `fetch-all-pages.spec.ts` | `fetchWholeList` com uma e com várias páginas, item repetido entre páginas, leitura incompleta e totais diferentes entre as páginas (`whole` falso) e falha de uma página |
| Páginas de categorias, contas e transações | com todas selecionadas, uma desmarcada que a recarga não traz continua descontada no contador; excluída na página, deixa de contar; depois de uma recarga que falhou e de outra que deu certo, a seleção avulsa só tem linhas carregadas |

### Tarefas

#### Lote 1: seleção que não esquece

- [X] T026 Testes: `list-selection.spec.ts`, `infinite-list.spec.ts` e `fetch-all-pages.spec.ts` (FR-032, SC-009)
- [X] T027 Implementar: `list-selection.ts`, `infinite-list.ts` e `fetch-all-pages.ts`, com as chamadas das três páginas ajustadas para compilar
- [X] T028 Testes: `transactions-page.spec.ts`, `categories-page.spec.ts` e `accounts-page.spec.ts` (FR-032). Implementar: as três páginas
- [X] T029 Suíte, lint e build verdes

A documentação viva (`docs/design.md`), o teste de uso e a revisão final ficam no plano da feature que adota a ação.
