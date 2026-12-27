# Plano: Gestão de categorias

**Spec**: [spec.md](./spec.md) · **Testes de caracterização**: `da60700` · **Contrato consumido**: [`categories-api.yaml`](../../../../back/docs/features/001-categorias/contracts/categories-api.yaml); a UI está em [`contracts/categories-ui.md`](./contracts/categories-ui.md)

Plano retroativo: documenta a arquitetura já entregue em `front/src/app/categories/` (e nas peças de `shared/` que ela usa). O trabalho que coube a esta feature foram testes de caracterização e o ajuste de dados de teste; nenhum código de produção mudou.

## Conferência com as regras

- Organização (F1): `categories/` com `pages/`, `components/`, `services/`, `types/` e `testing/`; URLs só nos services; a página guarda o estado e orquestra diálogo e mensagens; tabela, filtros e formulário não fazem HTTP. **Exceção aprovada pelo usuário**: o `CategoryForm` injeta o `ColorsService`, cujo `rxResource` (`providedIn: 'root'`, com um `HttpClient` sem interceptors) busca a paleta estática `public/data/default-colors.json` na primeira abertura do diálogo (`category-form.ts`, `colors.service.ts`); a paleta não é a API, e o service faz o papel de cache (SC-009); a alternativa, a página buscar a paleta e passá-la ao diálogo, a carregaria antes da hora. Também vale a exceção de `transactions/` (importa `categories.service.ts`, `types/category.ts` e `testing/category-fixture.ts`), registrada no [plan da 003](../002-transacoes/plan.md), até um ciclo de refatoração mover isso para `shared/`.
- Contrato (F2 e IV): só os endpoints de categorias de `back/docs/api.md` e do contrato; `types/category.ts` espelha `CategoryOutput` (oito campos) e `CategoryInput`. O contrato ainda documenta `dateRef` como `format: date-time`, e o front envia só `YYYY-MM-DD` (`categories.service.ts`); a API aceita a data sem hora, então não há efeito no front.
- Rotas (F2): `/categories`, pública e não renomeada; o link da quantidade usa `/transactions?categoryId=<id>`, que a 003 recebe.
- Banco (F3): nenhuma migration.
- Material (F4): componentes e tokens do Material em toda a página. Código próprio mínimo: a paleta de botões com `input type="color"` (o Material não tem seletor de cor) e a diretiva `shared/mat-chip-color` (contraste de 7:1, SC-005). Só desktop (diálogo de 400 px).
- Segurança (II): nomes e mensagens da API só por interpolação e `MatSnackBar`, sem `innerHTML` nem `bypassSecurityTrust*`; a validação do diálogo é só de experiência, e a API valida de novo; nenhum `console.*`, e todo `subscribe` trata o erro (o `httpResource` guarda o erro no estado, então o `HttpErrorResponse`, com o `?name=` buscado na URL, não chega ao `ErrorHandler` global); o `environment.ts` de produção usa HTTPS.
- Performance (III): rota lazy (`app.routes.ts`, `categories.routes.ts`); filtros, ordenação e agregação na API; debounce de 300 ms em "Nome"; `shallowEqual` nos signals `filters` e `sort` e `reloadWhenIdle` evitam consulta repetida (FR-023, SC-006); signals `deleting` e `restoring` evitam o clique repetido (FR-012, FR-013); paleta buscada uma vez (SC-009). Budgets do `angular.json` respeitados no último build medido (chunk lazy `categories-page` com cerca de 15 kB; bundle inicial com 633 kB, abaixo do aviso de 700 kB).
- Dependência nova: nenhuma.

## Mudanças

- **Telas e componentes** (`src/app/categories/`): `pages/categories-page` (estado: signals de filtros, visibilidade e ordenação, `httpResource` da lista, diálogo e mensagens), `components/categories-filters` (Signal Forms, debounce de 300 ms), `categories-table` (rótulo, link da quantidade, saldo, Editar/Excluir, estados) e `category-form` (Reactive Forms, diálogo). Reaproveita de `shared/`: `page-header`, `sort-menu`, `month-field`, `mat-chip-color`, `date-utils`, `datepicker-intl` (calendário em português), `shallow-equal` e `reload-when-idle`.
- **Serviços e tipos**: `categories.service.ts` (lista com os parâmetros, criar, atualizar, excluir), `colors.service.ts` (paleta), `types/category.ts`, `types/category-filters.ts` (só do front) e `testing/category-fixture.ts`.
- **`docs/design.md`**: nada muda; o rótulo segue o padrão de chip já documentado.

## Decisões

Detalhes e alternativas em [`research.md`](./research.md). Em resumo: filtros, ordenação, quantidade e saldo calculados pela API (princípio III); estado da lista num `httpResource` da página, com a comparação por conteúdo nos filtros e na ordenação; a paleta é um JSON estático, e não um endpoint novo; a exclusão é imediata, com "Desfazer" que recria a categoria (a API não restaura), em vez de confirmação.

## Testes previstos

Um `*.spec.ts` ao lado de cada arquivo de código (só `categories.routes.ts`, `types/` e `testing/` ficam sem, por não terem lógica). Os testes de caracterização desta feature cobrem comportamento já aceito e passam desde a primeira execução; cada um foi visto falhar uma vez, quebrando de propósito o comportamento coberto.

- `category-form.spec.ts`: `maxlength="100"` e contador "0/100", "N/100", "100/100" (FR-008); cor fora da paleta sem cor marcada e na "Cor personalizada" (Casos-limite); grupo "Cor" com `role="group"` e "Cor personalizada" (FR-020).
- `categories-page.spec.ts`: exclusão sem corpo de erro (rede) mostra "Não foi possível excluir a categoria." com "Fechar" e sem recarregar (FR-014); "Desfazer" recusado, com `detail` da API e com erro de rede (FR-013, FR-014); ocultar filtros não refaz a consulta nem os limpa (FR-015); recarga mantém as linhas, sem indicador (FR-006); título e dicas do cabeçalho (FR-001, FR-020). Os dados de teste usam respostas reais da API: nome só com espaços recusado com `400` e o `detail` do domínio, e a recusa de excluir com a mensagem do `DeleteCategoryUseCase`.
- `categories-table.spec.ts`: `<b>teste</b>` literal no rótulo (FR-021); dica de "Editar" (FR-020). O texto do `MatSnackBar` é exibido como texto pelo próprio Material, sem teste próprio.
- `shared/sort-menu/sort-menu.spec.ts`: a dica do botão é o `label()` "Ordenar: …" (FR-019, FR-020).
- `app.spec.ts`: em `/categories`, o item "Categorias" tem `aria-current="page"` (FR-001).
- Regressão dos desvios corrigidos: [`consulta-repetida-sem-mudanca`](../../bugs/consulta-repetida-sem-mudanca/) (FR-023), [`calendarios-em-ingles`](../../bugs/calendarios-em-ingles/) (FR-020) e [`clique-repetido-em-excluir`](../../bugs/clique-repetido-em-excluir/) (FR-012, FR-013).
- Sem teste, por decisão: "Limpar mês" no painel (coberto em `month-field.spec.ts`) e a "Cor personalizada" sobrescrita por uma paleta atrasada.

## Riscos

- Os dois últimos desvios foram corrigidos em 2026-12-27: [`link-da-quantidade-sem-o-mes`](../../bugs/link-da-quantidade-sem-o-mes.md) (FR-004) e [`dia-no-campo-mes`](../../bugs/dia-no-campo-mes.md) (FR-016, no campo compartilhado).
- Trabalho futuro, em ciclos próprios (os dois primeiros itens foram entregues na alteração de 2026-11-29, T005 a T009): remover `ColorsService.reload()`, sem uso em produção (`colors.service.ts:15`); mover `Category`, a fixture e a requisição da lista para `shared/` (exceção da F1 acima); uma feature de acessibilidade (pontos da spec). As correções no `shared/month-field` e essa refatoração mexem em peças desta página e precisam rodar os specs de `categories/`.

## Verificação

De dentro de `front/`: `npx ng test --watch=false` (suíte completa), `npm run lint` e `npm run build`, sem estouro de budget e com o chunk `categories-page` fora do bundle inicial. Manual, com a API no ar (`npm start`, `http://localhost:4200/categories`):

1. A lista vem em ordem A–Z, com o nome no rótulo colorido, a quantidade como link e o saldo em BRL (negativo em vermelho); no tema escuro, os tons do rótulo se invertem.
2. "Nova categoria": "0/100" e a primeira cor marcada; "Salvar" sem nome mostra "Informe um nome"; com nome, "Categoria criada.". "Editar" com "Cor personalizada": "Categoria salva.".
3. "Excluir" numa categoria sem transações: "Categoria excluída." e, ao desfazer, "Categoria restaurada."; com transações, o botão está desabilitado, com a dica.
4. Filtros: "Nome" (recarrega após a pausa), "Com transações", um mês (quantidades e saldos do mês); ocultar e exibir mantém os valores; ordenar por "Menor saldo primeiro" atualiza o botão e a marca.
5. Quantidade de uma categoria abre `/transactions?categoryId=<id>`. Com a API parada, "Recarregar" mostra "Não foi possível carregar as categorias."; um nome de 100 caracteres cabe no rótulo numa linha, com o cartão rolando na horizontal.

## Alteração de 2026-11-16: paginação

Entrega o FR-024 e o SC-010 da spec com as peças genéricas da [005](../005-paginacao/plan.md). Depende do contrato `categories-api.yaml` 2.0.0 do back (`5bdaafa`). As demais regras ficam como estão. Isto supera a D14 do [research](./research.md), que aceitava a lista sem paginação até uma medição.

### Mudanças

- **`CategoriesService`**:
  - `list(filters, sort, page)` acrescenta `page` e `pageSize`;
  - o novo `listAll()` devolve todas as categorias por nome (`orderBy=name&asc=true`), pela `fetchAllPages`. Ele serve à página de transações, sob a exceção à F1 já aprovada (plano da 002).
- **`categories-page`**:
  - um `httpResource<PagedList<Category>>`;
  - `urlPaging(() => [filters(), sort()])` e `watch` sobre a lista;
  - o `app-list-paginator` abaixo da tabela;
  - no `.scss`, o cartão vira uma coluna em que só as linhas rolam, e o paginador fica fixo.
- **`categories-table`**: recebe `Resource<PagedList<Category> | undefined>` e mostra os `items`.
- **`contracts/categories-ui.md`**: a resposta `PagedList<Category>`, o `listAll()`, o paginador e os parâmetros `page` e `pageSize` do endereço.

### Tarefas

- [X] T001 Testes: `categories.service.spec.ts` (`page` e `pageSize` enviados; `listAll` com uma e com várias páginas, em ordem de nome). Implementar: o service.
- [X] T002 [P] Testes: `categories-table.spec.ts` (linhas a partir de `items`; estados vazio e de erro). Implementar: a tabela.
- [X] T003 Testes: `categories-page.spec.ts`. Cobrir: primeira página com 10; troca de página e de tamanho com uma consulta e o endereço; `?page=` inicial; filtro, mês e ordenação voltando à página 1, com uma só consulta estando na página 3; recarga e exclusão mantendo a página; ida à última página; paginador oculto quando vazio ou no erro. Implementar: a página. Depende de T001 a T004 da 005.
- [X] T004 Atualizar `contracts/categories-ui.md`.

## Alteração de 2026-11-29: peças compartilhadas

Entrega o FR-025 e o SC-011 da spec. Encerra a exceção à F1 de `transactions/` (Conferência acima e [plan da 002](../002-transacoes/plan.md)) e os dois primeiros itens de trabalho futuro dos Riscos. As contas fazem o mesmo na [004](../004-contas/plan.md), com as mesmas decisões.

### Conferência com as regras

- **Organização (F1)**: depois da mudança, nenhuma feature importa de outra. `categories/` e `transactions/` passam a importar de `shared/categories/`. A exceção do `CategoryForm` com o `ColorsService` não muda.
- **Contrato (F2 e IV)**: os mesmos endpoints e parâmetros. `Category` continua espelhando o `CategoryOutput`.
- **Rotas, banco, Material, segurança e dependências**: nada muda.
- **Performance (III)**: as mesmas consultas (FR-025). O `shared/categories/` é importado só pelos chunks lazy de categorias e de transações e fica fora do bundle inicial.

### Mudanças

- **`shared/categories/`** (nova):
  - `category.ts`: `Category` e `CategoryInput`, movidos de `categories/types/category.ts`;
  - `category-fixture.ts`: `buildCategory`, movido de `categories/testing/`;
  - `category-list.service.ts`: `CategoryListService.listAll()`, movido do `CategoriesService`, com os testes dele.
- **`categories/`**: o `CategoriesService` fica com `list`, `create`, `update` e `delete`, e os imports de `Category`, `CategoryInput` e `buildCategory` passam a vir de `shared/categories/`.
- **`transactions/`**: a página injeta o `CategoryListService`, e os componentes e specs importam `Category` e `buildCategory` de `shared/categories/`.
- **`shared/colors/colors.service.ts`**: sai o `reload()`, com o teste `should fetch the palette again on reload`.
- **`contracts/categories-ui.md`** e **`../002-transacoes/contracts/transactions-ui.md`**: os módulos compartilhados e o `listAll()` com o novo dono.
- **`docs/design.md`**: nada muda.

### Decisões

- **Só o que mais de uma feature usa vai para `shared/`**: o tipo, a fixture e o `listAll()`. O CRUD e os filtros ficam em `categories/`, onde está a única tela que os usa. Mover o `CategoriesService` inteiro tiraria da feature o que é só dela. Escolha do usuário em 2026-11-29.
- **Um service próprio para o `listAll()`**, e não uma função solta: o padrão do projeto é service injetável com `HttpClient`, e a página de transações já o usa assim.
- **`CategoryInput` vai junto com `Category`**: os dois espelham o mesmo schema e ficam no mesmo arquivo, como hoje.
- **Sem regra de lint para barrar imports entre features**: evitaria regressão, mas é configuração nova sem pedido; fica como sugestão.

### Testes previstos

- `shared/categories/category-list.service.spec.ts`: os três testes de `describe('listAll')` saem do `categories.service.spec.ts` e vêm para cá, iguais.
- Os demais specs só trocam os caminhos dos imports. A suíte inteira prova o FR-025.

### Riscos

- Um import esquecido quebra a compilação, e não a execução: o build e a suíte acusam.

### Tarefas

- [X] T005 Testes: criar `shared/categories/category-list.service.spec.ts` com os testes de `listAll` e ver a suíte falhar (o service não existe).
- [X] T006 Implementar: `shared/categories/` (tipo, fixture e `CategoryListService`); tirar `listAll()` e os testes dele do `CategoriesService`; trocar os imports em `categories/` e `transactions/`; apagar `categories/types/category.ts` e `categories/testing/category-fixture.ts`.
- [X] T007 Remover o `ColorsService.reload()` e o teste dele.
- [X] T008 Verificação: suíte, lint e build pelo compose; nenhum import de `categories/` fora de `categories/`.
- [X] T009 Atualizar `contracts/categories-ui.md` e `../002-transacoes/contracts/transactions-ui.md`; `docs/design.md` não muda.

### Execução

- **TDD**: os specs de `shared/categories/` e `shared/accounts/` foram criados primeiro, e a suíte falhou por compilação (os services não existiam). Os testes de `listAll` saíram dos specs dos services de `categories/` e `accounts/` iguais aos de antes.
- **T008**: `ng test` passou com 579 testes em 49 arquivos (eram 580; saiu o do `reload()`). `npm run lint` e `npm run build` passaram. O bundle inicial ficou igual ao da `main` (655,18 kB), e os chunks lazy de categorias, contas e transações cresceram cerca de 0,7 kB cada, o custo do módulo compartilhado. Nenhum arquivo de uma feature importa de outra.

## Alteração de 2026-12-18: rolagem infinita, seleção e ordenação por coluna

Entregue pelo plano da [005](../005-paginacao/plan.md#alteração-de-2026-12-18-rolagem-infinita-seleção-e-ordenação-por-coluna), que reúne as peças comuns e as adoções das três listas.

## Alteração de 2026-12-25: excluir com transações

Entrega os FR-027 a FR-034 e os SC-013 a SC-015 da spec, e também o FR-020, o SC-011 e o SC-012 das [contas](../004-contas/spec.md): as duas páginas mudam do mesmo jeito, e as tarefas das duas ficam aqui. Depende do contrato 3.1.0 do back, já na `main` (`91c7ef8`). Feature pequena, com um portão só; mesmo assim passou pelo `reviewer` antes dele, porque a tela passa a apagar dados sem volta. Specs e plano aprovados pelo usuário em 2026-12-25.

### Conferência com as regras

- **Organização (F1)**: o diálogo e a condução da exclusão servem a duas features e ficam em `shared/`, sem HTTP: as chamadas ficam nos services de cada feature, e a página as entrega à peça comum. Nenhuma feature importa de outra.
- **Contrato (F2 e IV)**: só o que já existe: `DELETE …?deleteTransactions=true` ou `?moveTransactionsTo=<id>` (3.1.0), o `total` de `GET transactions?categoryId=<id>` (ou `accountId`) e o `listAll()` de `shared/`. O back não muda.
- **Rotas e banco (F2 e F3)**: nada muda. Se o back voltar à versão anterior à 3.1.0, ele ignora os parâmetros e recusa a exclusão com 400: nada se perde.
- **Material (F4)**: `MatDialog`, `MatRadio`, `MatSelect` e `MatFormField`. O `MatRadio` é novo no projeto, mas vem do pacote já instalado. Código próprio: só o layout do diálogo.
- **Segurança (II)**: nomes por interpolação. A escolha é explícita: o service só envia um dos parâmetros quando o recebe, e a API recusa os dois juntos.
- **Performance (III)**: duas leituras em paralelo antes do diálogo (SC-015): o total, com uma transação por página, e os destinos, de 100 em 100. O `MatRadio` só entra nos chunks de contas e de categorias.

### Mudanças

- **`shared/delete-with-transactions/`** (nova):
  - `transactions-choice.ts`: `TransactionsChoice`, que é `{ deleteTransactions: true }` ou `{ moveTransactionsTo: string }`;
  - `delete-with-transactions-dialog.{ts,html,scss}`: o diálogo (FR-029 e FR-030), de apresentação. Recebe o nome, a quantidade, os destinos, os textos e a função que envia a escolha;
  - `row-deletion.ts`: `rowDeletion(options)`, no molde de `infiniteList` e `listSelection`. Guarda as linhas em exclusão (`deleting`, hoje em cada página) e conduz a exclusão na hora, a preparação, o cancelamento, o diálogo e as recusas (FR-027, FR-028 e FR-031 a FR-033). A página entrega a lista, a seleção, as chamadas do service, os textos, o que o "Desfazer" faz e o botão que recebe o foco.
- **`AccountsService`** e **`CategoriesService`**: `delete(id, choice?)` e `countTransactions(id)`.
- **`accounts-table`** e **`categories-table`**: o "Excluir" deixa de olhar o `canDelete`; a linha em exclusão continua bloqueada, com o spinner.
- **`accounts-page`** e **`categories-page`**: trocam o `delete` e o `deleting` próprios pelo `rowDeletion`; "Recarregar", o formulário e o "Desfazer" cancelam a preparação.
- **`docs/design.md`**, "Confirmação": o diálogo que pede uma escolha antes de apagar.
- **`contracts/categories-ui.md`**: o `delete` da tabela, o diálogo e as mensagens.

### Decisões

- **Uma peça comum para conduzir a exclusão, e não uma cópia em cada página.** Hoje as duas páginas repetem o `delete`. Com a preparação, o cancelamento e as recusas, seriam cerca de 100 linhas em dobro, numa ação que apaga dados: um acerto feito só de um lado seria um defeito sério. As transações e os layouts continuam com a exclusão deles, que é outra.
- **A busca vem antes do diálogo**, com o andamento na linha, como na exclusão em massa das transações. Abrir o diálogo antes e carregar dentro dele pediria mais estados (carregando, falha, sem transações) num diálogo destrutivo.
- **A quantidade vem do `total` de `GET transactions`**, e não do `transactionCount` das categorias, que segue o mês do filtro, e que a lista de contas nem tem.
- **400 e 404 ao confirmar fecham o diálogo.** O que ele mostra já não vale (destino ou categoria que não existem mais), e tentar de novo falharia sempre. As outras falhas o deixam aberto. O front olha só o status, e não o texto da API.
- **400 na exclusão na hora leva à preparação**, uma vez só: sem a escolha, a única recusa possível é a das transações. Uma segunda recusa mostra o erro, para não entrar em ciclo.
- **Só uma recarga iniciada depois do clique cancela a preparação.** Nas transações, o botão da exclusão em massa fica desabilitado durante a recarga, e aqui o "Excluir" da linha não. Por isso, quem pede a recarga cancela a preparação antes (a página e o próprio `rowDeletion`), em vez de observar o `reloading()`, como faz a `transactions-page`: senão, o fim de uma recarga em andamento tiraria o spinner sem abrir o diálogo. Uma nova consulta (filtro ou ordenação) cancela pelo `query` da lista.
- **O botão que confirma é `type="button"`**, e o diálogo não tem envio de formulário: num `<form>`, Enter sobre uma opção confirmaria a exclusão (FR-030).
- **Só o destino fica por escolher**: com um destino já marcado, um clique distraído moveria tudo para a primeira categoria da lista.

### Testes previstos

- `delete-with-transactions-dialog.spec.ts`: os textos de 1 e de 1.234 transações; as opções, o aviso de cada uma e a ausência dele nas contas; sem destinos; destino obrigatório, com o erro e o foco; o destino mantido ao trocar de opção; a escolha enviada em cada caso; espera, falha e nova tentativa; Enter numa opção; foco inicial; descrição e nome do grupo.
- `row-deletion.spec.ts`: cada caminho do FR-027, do FR-028 e do FR-031 ao FR-033, com os cancelamentos, a recarga já em andamento no clique, o "Voltar" com o diálogo aberto e com o pedido enviado, a recarga ao cancelar depois de uma falha e o foco em cada saída.
- Services: os parâmetros do `DELETE` em cada escolha e sem ela, e o `countTransactions`.
- Páginas: a ligação com o `rowDeletion` (textos, chamadas e cancelamento). Os testes atuais da exclusão na hora e do "Desfazer" continuam como estão.
- **Testes que mudam de expectativa**, porque conferiam o bloqueio:
  - `accounts-table.spec.ts:176` e `categories-table.spec.ts:160` e `:209` (o "Excluir" desabilitado e a dica);
  - `accounts-page.spec.ts:456` e `categories-page.spec.ts:500` (a recusa por transações passa a abrir o diálogo);
  - `accounts-page.spec.ts:582` e `:599` e `categories-page.spec.ts:626` e `:643` usam um 400 como recusa qualquer: passam a usar um 500, com as mesmas verificações.

### Riscos

- **Exclusão sem volta**: a confirmação é a única proteção. Por isso, o foco inicial fica em "Cancelar", Enter não confirma e a opção marcada é a que preserva as transações.
- **A quantidade pode mudar entre abrir e confirmar**: aceito na spec do back; vale para um usuário só.
- **Mover para uma categoria não deixa rastro**: depois, nada indica de onde cada transação veio. O diálogo avisa que os gastos por categoria mudam.

### Tarefas

- [X] T010 [P] Testes: `categories.service.spec.ts` e `accounts.service.spec.ts` (FR-028, FR-034). Implementar: `TransactionsChoice`, `delete(id, choice?)` e `countTransactions(id)`.
- [X] T011 Testes: `delete-with-transactions-dialog.spec.ts` (FR-029, FR-030; FR-020 das contas). Implementar: o diálogo.
- [X] T012 Testes: `row-deletion.spec.ts` (FR-027, FR-028, FR-031 a FR-033, SC-013). Implementar: `rowDeletion`.
- [X] T013 Testes: `categories-table.spec.ts` e `categories-page.spec.ts` (FR-027, FR-028, FR-031). Implementar: a tabela e a página de categorias.
- [X] T014 Testes: `accounts-table.spec.ts` e `accounts-page.spec.ts` (FR-020 e SC-011 das contas). Implementar: a tabela e a página de contas.
- [X] T015 Verificação: suíte, lint e build pelo compose, sem aviso de budget; nenhum import entre features; o tempo até o diálogo abrir com 20.000 transações e 50 contas e categorias, num banco descartável (SC-015; SC-012 das contas). Medido em 2026-12-25: até 0,07 s nas categorias e 0,11 s nas contas.
- [X] T016 Teste de uso com o `end-user`, num banco descartável com dados fictícios: os cenários 11 a 19 e os 15 e 16 das contas.
- [X] T017 Atualizar `docs/design.md` ("Confirmação"), `contracts/categories-ui.md`, o `ROADMAP.md` (saem o R12, o R13 e a etapa E) e o `CHANGELOG.md`.
