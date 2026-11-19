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
