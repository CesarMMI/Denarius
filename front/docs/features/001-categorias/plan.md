# Plano: Gestão de categorias

**Spec**: [spec.md](./spec.md) · **Testes de caracterização**: `da60700` · **Contrato consumido**: [`categories-api.yaml`](../../../../back/docs/features/001-categorias/contracts/categories-api.yaml)

Plano retroativo: documenta a arquitetura já entregue em `front/src/app/categories/` (e nas peças de `shared/` que ela usa). O trabalho que coube a esta feature foram testes de caracterização e o ajuste de dados de teste; nenhum código de produção mudou.

## Conferência com as regras

- Organização (F1): `categories/` com `pages/`, `components/`, `services/`, `types/` e `testing/`; URLs só nos services; a página guarda o estado e orquestra diálogo e mensagens; tabela, filtros e formulário não fazem HTTP. As duas exceções aprovadas pelo usuário acabaram: a de `transactions/`, que importava de `categories/`, em 2026-11-29, e a do formulário com o `ColorsService`, em 2026-12-27 (as seções dessas datas).
- Contrato (F2 e IV): só os endpoints de categorias de `back/docs/api.md` e do contrato; `types/category.ts` espelha `CategoryOutput` (oito campos) e `CategoryInput`. O contrato ainda documenta `dateRef` como `format: date-time`, e o front envia só `YYYY-MM-DD` (`categories.service.ts`); a API aceita a data sem hora, então não há efeito no front.
- Rotas (F2): `/categories`, pública e não renomeada; o link da quantidade usa `/transactions?categoryId=<id>`, que a 003 recebe.
- Banco (F3): nenhuma migration.
- Material (F4): componentes e tokens do Material em toda a página. Código próprio mínimo: a paleta de botões com `input type="color"` (o Material não tem seletor de cor) e a diretiva `shared/mat-chip-color` (contraste de 7:1, SC-005). Só desktop (diálogo de 400 px).
- Segurança (II): nomes e mensagens da API só por interpolação e `MatSnackBar`, sem `innerHTML` nem `bypassSecurityTrust*`; a validação do diálogo é só de experiência, e a API valida de novo; nenhum `console.*`, e todo `subscribe` trata o erro (o `httpResource` guarda o erro no estado, então o `HttpErrorResponse`, com o `?name=` buscado na URL, não chega ao `ErrorHandler` global); o `environment.ts` de produção usa HTTPS.
- Performance (III): rota lazy (`app.routes.ts`, `categories.routes.ts`); filtros, ordenação e agregação na API; debounce de 300 ms em "Nome"; `shallowEqual` nos signals `filters` e `sort` e `reloadWhenIdle` evitam consulta repetida (FR-023, SC-006); signals `deleting` e `restoring` evitam o clique repetido (FR-012, FR-013); nenhuma requisição ao abrir o diálogo (SC-009). Budgets do `angular.json` respeitados: bundle inicial com 663,93 kB em 2026-12-27, abaixo do aviso de 700 kB.
- Dependência nova: nenhuma.

## Mudanças

- **Telas e componentes** (`src/app/categories/`): `pages/categories-page` (estado: signals de filtros, visibilidade e ordenação, `httpResource` da lista, diálogo e mensagens), `components/categories-filters` (Signal Forms, debounce de 300 ms) e `categories-table` (rótulo, link da quantidade, saldo, Editar/Excluir, estados). Reaproveita de `shared/`: `name-color-form` (o diálogo de criar e editar, em Reactive Forms, com a paleta), `page-header`, `sort-menu`, `month-field`, `mat-chip-color`, `date-utils`, `datepicker-intl` (calendário em português), `shallow-equal` e `reload-when-idle`.
- **Serviços e tipos**: `categories.service.ts` (lista com os parâmetros, criar, atualizar, excluir), `types/category.ts`, `types/category-filters.ts` (só do front) e `testing/category-fixture.ts`.
- **`docs/design.md`**: nada muda; o rótulo segue o padrão de chip já documentado.

## Decisões

Detalhes e alternativas em [`research.md`](./research.md). Em resumo: filtros, ordenação, quantidade e saldo calculados pela API (princípio III); estado da lista num `httpResource` da página, com a comparação por conteúdo nos filtros e na ordenação; a paleta vem com a aplicação, e não de um endpoint novo (desde 2026-12-27, no código, e não num arquivo); a exclusão é imediata, com "Desfazer" que recria a categoria (a API não restaura), em vez de confirmação.

## Testes previstos

Um `*.spec.ts` ao lado de cada arquivo de código (só `categories.routes.ts`, `types/` e `testing/` ficam sem, por não terem lógica). Os testes de caracterização desta feature cobrem comportamento já aceito e passam desde a primeira execução; cada um foi visto falhar uma vez, quebrando de propósito o comportamento coberto.

- `shared/name-color-form/name-color-form.spec.ts`: `maxlength="100"` e contador "0/100", "N/100", "100/100" (FR-008); cor fora da paleta sem cor marcada e na "Cor personalizada" (Casos-limite); grupo "Cor" com `role="group"` e "Cor personalizada" (FR-020).
- `categories-page.spec.ts`: exclusão sem corpo de erro (rede) mostra "Não foi possível excluir a categoria." com "Fechar" e sem recarregar (FR-014); "Desfazer" recusado, com `detail` da API e com erro de rede (FR-013, FR-014); ocultar filtros não refaz a consulta nem os limpa (FR-015); recarga mantém as linhas, sem indicador (FR-006); título e dicas do cabeçalho (FR-001, FR-020). Os dados de teste usam respostas reais da API: nome só com espaços recusado com `400` e o `detail` do domínio, e a recusa de excluir com a mensagem do `DeleteCategoryUseCase`.
- `categories-table.spec.ts`: `<b>teste</b>` literal no rótulo (FR-021); dica de "Editar" (FR-020). O texto do `MatSnackBar` é exibido como texto pelo próprio Material, sem teste próprio.
- `shared/sort-menu/sort-menu.spec.ts`: a dica do botão é o `label()` "Ordenar: …" (FR-019, FR-020).
- `app.spec.ts`: em `/categories`, o item "Categorias" tem `aria-current="page"` (FR-001).
- Regressão dos desvios corrigidos: [`consulta-repetida-sem-mudanca`](../../bugs/consulta-repetida-sem-mudanca/) (FR-023), [`calendarios-em-ingles`](../../bugs/calendarios-em-ingles/) (FR-020) e [`clique-repetido-em-excluir`](../../bugs/clique-repetido-em-excluir/) (FR-012, FR-013).
- Sem teste, por decisão: "Limpar mês" no painel (coberto em `month-field.spec.ts`).

## Riscos

- Os dois últimos desvios foram corrigidos em 2026-12-27: [`link-da-quantidade-sem-o-mes`](../../bugs/link-da-quantidade-sem-o-mes.md) (FR-004) e [`dia-no-campo-mes`](../../bugs/dia-no-campo-mes.md) (FR-016, no campo compartilhado).
- Trabalho futuro, em ciclos próprios (os dois primeiros itens foram entregues na alteração de 2026-11-29): remover `ColorsService.reload()`, sem uso em produção (`colors.service.ts:15`); mover `Category`, a fixture e a requisição da lista para `shared/` (exceção da F1 acima); uma feature de acessibilidade (pontos da spec). As correções no `shared/month-field` e essa refatoração mexem em peças desta página e precisam rodar os specs de `categories/`.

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

### Execução

- **TDD**: os specs de `shared/categories/` e `shared/accounts/` foram criados primeiro, e a suíte falhou por compilação (os services não existiam). Os testes de `listAll` saíram dos specs dos services de `categories/` e `accounts/` iguais aos de antes.
- **Verificação**: `ng test` passou com 579 testes em 49 arquivos (eram 580; saiu o do `reload()`). `npm run lint` e `npm run build` passaram. O bundle inicial ficou igual ao da `main` (655,18 kB), e os chunks lazy de categorias, contas e transações cresceram cerca de 0,7 kB cada, o custo do módulo compartilhado. Nenhum arquivo de uma feature importa de outra.

## Alteração de 2026-12-18: rolagem infinita, seleção e ordenação por coluna

Entregue pelo plano da [005](../005-paginacao/plan.md#alteração-de-2026-12-18-rolagem-infinita-seleção-e-ordenação-por-coluna), que reúne as peças comuns e as adoções das três listas.

## Alteração de 2026-12-25: excluir com transações

Entrega os FR-027 a FR-034 e os SC-013 a SC-015 da spec, e também o FR-020, o SC-011 e o SC-012 das [contas](../004-contas/spec.md): as duas páginas mudam do mesmo jeito, e as duas mudanças ficam neste plano. Depende do contrato 3.1.0 do back, já na `main` (`91c7ef8`). Feature pequena, com um portão só; mesmo assim passou pelo `reviewer` antes dele, porque a tela passa a apagar dados sem volta. Specs e plano aprovados pelo usuário em 2026-12-25.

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
- **O tempo até o diálogo abrir**, com 20.000 transações e 50 contas e categorias, num banco descartável, foi de até 0,07 s nas categorias e 0,11 s nas contas (medido em 2026-12-25; a meta do SC-015, e do SC-012 das contas, é 1 s).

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

## Alteração de 2026-12-27: a spec só com o que vale hoje

Pela regra "A spec diz o que vale hoje" do `AGENTS.md`, antes do R58 do `ROADMAP.md`. Só documentação: nenhum comportamento muda. A [spec](./spec.md) era o texto original com quatro alterações empilhadas; agora é um texto só, por assunto. As seções acima deste plano, o [research](./research.md) e o contrato da tela (removido depois, ver [`docs/historico.md`](../../historico.md)) citam a spec como ela era na data deles; a última versão com as alterações é a do commit `9f7055b`.

O que ficou manteve o número. O que saiu, e onde está a regra de hoje:

| Saiu | Hoje |
| --- | --- |
| FR-015 (exibir e ocultar os filtros) | filtros sempre à vista: FR-026 |
| FR-019 (menu de ordenação) | FR-026 |
| FR-024, SC-010 (paginação) | FR-026, SC-012 |
| FR-025, SC-011 (peças compartilhadas) | entregues em 2026-11-29; valiam só para aquela mudança |
| SC-003 | SC-013 |
| cenário 7 (exclusão bloqueada) | cenários 11 e 19 |

Decisões:

- **Os números ficam fixos também nos cenários**, como na [006](../006-importacao-de-transacoes/plan.md).
- **Duas correções, sem mudar a tela**: o FR-001 diz o lugar de hoje no menu, entre "Importação" e "Contas"; e o SC-006 e o SC-012 lembram dos lotes que uma janela alta pede, como a [005](../005-paginacao/spec.md) já dizia.
- **As tarefas entregues saem deste plano**, pela regra do `AGENTS.md`: até 2026-12-30, da T001 à T046. A única medição que só estava numa tarefa foi para as decisões de 2026-12-25.

Revisão final (`reviewer`, 2026-12-27): aprovada. Conferiu 231 itens das duas specs antigas, com os casos-limite e o "Fora de escopo", e nenhuma regra se perdeu. Os quatro achados, um médio e três baixos, eram citações a tarefas que saíram, a conta em três itens da 002 e as metas de tempo da 005; estão corrigidos.

## Alteração de 2026-12-27: a paleta no código

Entrega o R66 do `ROADMAP.md`: mudam o FR-009, o SC-007, o SC-009 e um caso-limite da [spec](./spec.md). Vale também para as contas, que herdam o diálogo ([004](../004-contas/spec.md), FR-004). Feature pequena, só no front. Spec e plano aprovados pelo usuário em 2026-12-27.

**Por quê**: são 11 cores fixas, buscadas por HTTP na primeira abertura do diálogo. O pedido pode falhar em silêncio, e já falhou por quase um mês sem ninguém notar ([`paleta-de-cores-nao-aparece`](../../bugs/paleta-de-cores-nao-aparece.md)): as categorias e as contas novas começavam em preto. E, se demora, troca a cor que a pessoa já escolheu.

### Conferência com as regras

- Organização (F1): acaba a exceção aprovada em 2026-10-05 (D4 do [research](./research.md)); o formulário não provoca mais HTTP.
- Contrato, rotas e banco (F2, F3): nada muda. Material (F4): nenhum componente novo. Segurança (II): nada muda. Dependência nova: nenhuma.
- Performance (III): um pedido a menos. O bundle inicial fica igual (663,93 kB, medido numa cópia).

### Mudanças

- **`shared/name-color-form/name-color-form.ts`**: a constante `DEFAULT_COLORS`, com as 11 cores na ordem da spec, no lugar do `ColorsService`. Uma categoria ou conta nova já começa com a primeira, e sai o `effect` que a trocava depois.
- **Saem** `shared/colors/colors.service.ts`, com o teste dele, e `public/data/default-colors.json`.
- **Documentos**: `docs/design.md` (onde está a paleta), `docs/historico.md` (o `ColorsService`) e a skill `write-front-tests` (sai a dica do formulário que carrega algo, e o modelo de teste de um service com resource passa a ser outro).

### Decisões

- **A constante fica no arquivo do formulário**, o único que a usa. Uma pasta `shared/colors/` para um valor só não se paga (princípio V).
- **Mudar uma cor pede um build novo.** Antes, bastava trocar o JSON publicado. A paleta não mudou desde que foi criada, e mudá-la já pedia mexer no repositório.
- **Duas falhas do mesmo diálogo ficam de fora**, porque já existiam e não vêm da paleta: escolher na "Cor personalizada" o código exato de uma cor da paleta não a marca até reabrir, e o que se digita enquanto "Salvar" espera se perde. O `scenario-finder` as apontou, e as duas saíram na alteração seguinte (R69).
- **Isto supera** a decisão "Paleta padrão: arquivo estático, buscada uma vez" e a D4 do research, que ficam lá como eram.

### Testes previstos

- `name-color-form.spec.ts`, para conta e para categoria: a paleta completa, com a primeira cor marcada, logo na abertura, sem esperar nada (FR-009 e SC-009). Os outros testes ficam com as mesmas verificações e passam a conferir as 11 cores da spec, escritas no teste, em vez de 3 inventadas.
- **Testes que saem**, porque o que verificam deixa de existir:
  - os quatro do `colors.service.spec.ts`: o endereço do arquivo, a espera, a chegada e a falha;
  - `should still offer a custom color when the palette fails to load`, do `name-color-form.spec.ts`. A "Cor personalizada" continua coberta por `should save a custom color`.

**Prova numa cópia do front**: 8 dos 15 testes do formulário falham no código de hoje (sem o arquivo respondido), e todos passam com a solução. A suíte completa passa com 1.822 testes (eram 1.826), e o lint, o build e o Prettier, sem aviso.

**Teste de uso** (2026-12-27, no banco em memória): nos dois diálogos, as 11 cores já estão na abertura, com a primeira marcada, e nenhuma requisição é feita (SC-009, medido no navegador). O `end-user` criou e editou contas e categorias com cor da paleta, fora dela e personalizada, e a cor escolhida foi sempre a salva. As observações dele são de aparência, já existiam e estão no `ROADMAP.md`.

**Revisão final** (`reviewer`, 2026-12-27): aprovada, com três achados baixos, nomes e uma medição antigos neste plano, no da 004 e no contrato da tela, já corrigidos.

### Riscos

- **Uma cor errada na constante** mudaria a paleta sem ninguém notar. O teste traz as 11 cores da spec escritas à parte, e não importa a constante.
- **Uma aba aberta antes da atualização** ainda pede o arquivo que saiu, e o diálogo abre só com a "Cor personalizada" até recarregar a página. Aceito: ainda não há versão publicada, só o ambiente de desenvolvimento.

## Alteração de 2026-12-27: o nome vazio e a espera nos diálogos

Entrega o R60 e o R69 do `ROADMAP.md`: mudam o FR-008, o FR-009, o FR-010, os cenários 3 e 5 e os casos-limite do "Nome" e do "Salvar" na [spec](./spec.md), com o cenário 20 novo. O FR-030 deixa de citar o FR-010 e diz a mesma regra por extenso. A mesma mudança vale para os outros diálogos de criar e editar: conta ([004](../004-contas/spec.md)), transação ([002](../002-transacoes/spec.md), cenário 11 e FR-016) e layout ([006](../006-importacao-de-transacoes/spec.md), FR-038 e FR-042). As tarefas ficam só aqui. Feature pequena, só no front, sem mudar a API. Spec e plano aprovados pelo usuário em 2026-12-27.

**Por quê**: um nome só com espaços ia à API, e a recusa aparecia no rodapé, longe do campo. O que se digitava enquanto "Salvar" esperava se perdia sem aviso, porque o diálogo fecha com o que foi enviado. E uma cor da paleta escolhida pela "Cor personalizada" não aparecia marcada, porque o navegador devolve o código em minúsculas.

### Conferência com as regras

- Organização (F1): a espera dos três diálogos vai para `shared/`, porque três features a usam. Contrato, rotas e banco (F2, F3): nada muda. Material (F4): nenhum componente novo.
- Segurança (II): a validação do front é só para quem usa; a API continua a recusar o nome vazio. Dependência nova: nenhuma.
- Performance (III): um pedido a menos num nome só com espaços. O bundle inicial fica igual (663,93 kB, medido numa cópia).

### Mudanças

- **`shared/dialog-saving/dialog-saving.ts`** (novo): `dialogSaving(form)` devolve o `saving` e o `save(pedido, resultado)`. Ele desabilita o formulário, impede o diálogo de fechar, fecha-o quando a API aceita e, na recusa, desfaz tudo e devolve o foco.
- **`name-color-form`, `transaction-form` e `layout-dialog`** usam o `dialogSaving`, no lugar das três cópias desse código. A de layout já desabilitava os campos. "Salvar" passa a usar o `disabledInteractive` do Material, como os botões das tabelas: desabilitado, mas ao alcance do teclado.
- **`name-color-form`**: o nome exige algo além de espaços, como a descrição da transação já faz; as cores da paleta também ficam desabilitadas na espera; e a comparação com a paleta ignora maiúsculas. **`layout-dialog`**: a mesma regra do nome.
- **Documentos**: `docs/design.md` (diálogos) e a skill `scaffold-feature`.

### Decisões

- **Desabilitar os campos, e não guardar o que se digita.** Aceitar mudanças na espera pediria um segundo "Salvar" ou um aviso de que algo ficou de fora. O diálogo de layout já desabilita.
- **O foco volta para onde estava.** O navegador tira o foco de um campo desabilitado. Sem isto, quem salva com Enter perderia, numa recusa, o lugar que hoje mantém. Só volta se a pessoa não o levou a outro controle.
- **"Salvar" segura o foco na espera.** Com tudo desabilitado, dois Tab chegavam ao menu da página de trás (medido no navegador), onde um Enter agiria. Pelo código, o diálogo de layout é assim hoje. Com o `disabledInteractive`, Tab para em "Salvar", e Enter nele não envia de novo.
- **Uma função, e não uma classe base**, como a `rowSaving` das páginas: cada diálogo continua um componente comum.
- **Os diálogos de excluir ficaram de fora** desta mudança; a seguinte cuida deles.
- **O nome vai à API como foi digitado**, com os espaços das pontas, que ela remove. Já era assim.
- **A borda vermelha sem mensagem do R60 não se confirmou.** Clicar numa cor, com ou sem passar pelo nome, e sair dele com Tab mostram "Informe um nome". O FR-008 agora diz quando a mensagem aparece.
- **O aviso da recusa não é cortado pela volta do foco**: o `MatSnackBar` o anuncia 150 ms depois, em `polite` (lido no código do Material, sem teste com um leitor de tela).

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `dialog-saving.spec.ts` (novo) | a espera, o aceite e a recusa; o foco que volta ao campo ou a "Salvar", e que fica onde a pessoa o levou; e a recusa que chega depois de o navegador fechar o diálogo |
| `name-color-form.spec.ts` | o nome só com espaços, também os não separáveis (FR-008); a cor da paleta em minúsculas (FR-009); os campos e as cores desabilitados na espera e habilitados na recusa (FR-010) |
| `transaction-form.spec.ts` | todos os campos desabilitados na espera e habilitados na recusa (002, FR-016) |
| `layout-dialog.spec.ts` | o nome só com espaços, nos três modos (006, FR-038) |

Três testes de hoje mudam a forma de uma verificação, com a mesma regra: "should block "Salvar", "Cancelar", Esc and a click outside…", nos três diálogos, passa a ler o `aria-disabled` de "Salvar" no lugar do `disabled`. O "should stay open with what was typed…" faz o mesmo depois da recusa.

**Prova numa cópia do front**: dos 19 testes novos, 7 são da função nova, e os outros 12 falham no código de hoje. Com a solução, a suíte completa passa com 1.841 testes (eram 1.822), e o lint, o build e o Prettier, sem aviso. No navegador, com a API pausada e depois derrubada, digitar, Esc, Tab e Enter não tiveram efeito na espera, e o foco voltou ao nome depois da falha. Numa transação com a categoria excluída, voltou à descrição, com "Categoria não encontrada.".

**Execução**: 21 testes falharam antes do código, 12 dos novos dos diálogos, 5 da função nova e os 4 que passaram a ler o `aria-disabled`. Suíte com 1.841 testes, lint, build (inicial 663,93 kB) e Prettier limpos.

**Teste de uso** (2026-12-27, no banco em memória): o `end-user` fez os sete passos nos quatro diálogos, com uma recusa real ("Categoria não encontrada."), e continuou a digitar no mesmo campo sem clicar de novo. Enter três vezes e duplo clique em "Salvar" não duplicaram nada. A espera do layout foi conferida à parte, com a API pausada: tudo desabilitado, e o Tab parado em "Salvar". Ele estranhou "Informe um nome" ao clicar numa cor antes do nome, que o FR-008 decide, e o foco que não vai ao "Nome" depois do clique em "Salvar", que está fora de escopo. As observações de aparência foram para o `ROADMAP.md`.

**Revisão final**: aprovada, com dois achados baixos, os dois de comportamento certo sem teste, corrigidos sem uma nova rodada: o erro do nome só depois de sair do campo (`name-color-form.spec.ts`) e a volta do foco a um campo da definição (`layout-dialog.spec.ts`). Com eles, a suíte tem 1.844 testes.

### Riscos

- **O jsdom não tira o foco de um campo desabilitado.** O teste imita isso, e o comportamento real foi conferido no navegador.
- **Um diálogo novo que não use o `dialogSaving`** volta a ter os mesmos problemas. A skill `scaffold-feature` passa a citá-lo.
- **Limites aceitos**, todos raros: uma cor escolhida na espera, numa janela da "Cor personalizada" que continue aberta, muda a cor à vista, e não a enviada; e um nome feito só de caracteres invisíveis incomuns, como o espaço de largura zero, passa no campo, como passa na API.

## Alteração de 2026-12-28: o foco nos diálogos de excluir

Entrega o R70 do `ROADMAP.md`: mudam o cenário 17 e o FR-030 da [spec](./spec.md), que valem também para as contas ([004](../004-contas/spec.md), FR-020), e o cenário 30 e o FR-041 da [002](../002-transacoes/spec.md). As tarefas ficam só aqui. Feature pequena, só no front, sem mudar a API. Spec e plano aprovados pelo usuário em 2026-12-28.

**Por quê**: ao confirmar uma exclusão, o diálogo desabilita tudo até a resposta. O navegador tira o foco do botão desabilitado, o segundo Tab chega ao menu da página de trás, onde um Enter agiria, e numa falha o foco não volta. Medido no navegador nos dois diálogos.

### Conferência com as regras

- Organização (F1), contrato e rotas (F2), banco (F3): nada muda. Material (F4): uma opção do próprio botão. Segurança (II) e dependências: nada muda. Performance (III): nenhum pedido a mais; o bundle inicial fica igual (663,93 kB, medido numa cópia).

### Mudança

`delete-with-transactions-dialog.html` e `delete-selected-dialog.html`: o botão que confirma usa o `disabledInteractive`, como o "Salvar" dos diálogos de criar e editar. Ele continua desabilitado para quem vê e para os leitores de tela, mas não perde o foco. O `docs/design.md` diz a regra para todo diálogo que grava.

### Decisões

- **Sem a `dialogSaving`.** Ela devolve o foco porque "Salvar" pode partir de um campo, com Enter. Aqui só o botão confirma, então basta ele não perder o foco: um atributo em cada diálogo. Usá-la pediria adaptá-la a um diálogo sem formulário e a outro que a própria página fecha.
- **O R68 não entra**, embora viesse junto: medido, o problema não é o que o roadmap dizia ([plan da 006](../006-importacao-de-transacoes/plan.md), "Riscos" das marcações que mudam sem a pessoa ver).
- **O segundo clique continua sem efeito.** Com o `disabledInteractive`, o clique chega ao código, que já o recusa enquanto espera; antes, o navegador nem o entregava. Os testes que clicam de novo na espera passam a cobrir essa guarda.

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `delete-with-transactions-dialog.spec.ts` | na espera e depois da falha, o foco fica no botão que confirma (FR-030) |
| `delete-selected-dialog.spec.ts` | o mesmo com "Excluir" (002, FR-041) |

Três testes de hoje mudam a forma de uma verificação, com a mesma regra: "should stay open, … until the API answers", nos dois diálogos, e "should stay open after a failure, ready to ask for the same again" passam a ler o `aria-disabled` do botão que confirma no lugar do `disabled`.

**Prova numa cópia do front**: 4 testes falham no código de hoje, os 2 novos e os 2 da espera. Com a solução, a suíte completa passa com 1.846 testes (eram 1.844), e o lint, o build e o Prettier, sem aviso. No navegador, com a API pausada, Tab, Shift+Tab, Enter e Esc não tiraram o foco do botão nem enviaram de novo; com ela derrubada, a mensagem apareceu, e o foco continuou nele. Conferido em "Excluir 1 transação?" e em "Excluir a conta Carteira?". No primeiro, um clique em "Cancelar" ou fora, na espera, deixou o foco no diálogo, e o Tab seguinte o levou a "Excluir".

**Execução**: os 4 testes previstos falharam antes do código. Suíte com 1.846 testes, lint, build (inicial 663,93 kB) e Prettier limpos.

**Teste de uso** (2026-12-28, no banco em memória): o `end-user` excluiu uma conta só com o teclado, uma categoria com clique duplo e três transações com Enter duas vezes, sem nada em duplicidade, e viu o diálogo fechar quando o destino já não existia. A espera e a falha foram conferidas à parte, com a API pausada e derrubada, em "Mover e excluir": o foco ficou no botão, e um novo Enter, com a API de volta, excluiu. As observações de aparência foram para o `ROADMAP.md`.

**Revisão final**: aprovada, com três achados baixos. Os dois testes novos passaram a cobrir também a falha, e a numeração das tarefas foi corrigida. O cenário 17 fica como está: descreve o caminho sem cliques na espera.

### Riscos

- **O jsdom não tira o foco de um botão desabilitado.** O teste tira o foco e o põe de volta, o que só funciona num botão que o aceita; o comportamento real foi conferido no navegador.
- **Limites aceitos**, apontados pelo `scenario-finder`:
  - depois da falha, clicar em "Fechar" na mensagem de erro leva o foco para fora do diálogo, e o Tab seguinte chega ao menu (medido). A mensagem fica fora do diálogo, então pelo código vale também para "Salvar", e a correção seria outra. Vai para o `ROADMAP.md` na entrega;
  - com a API fora do ar, cada Enter depois de uma falha confirma de novo, também com a tecla segurada. É seguro: a exclusão é a mesma, e a API responde se já não há o que excluir;
  - os leitores de tela ouvem só que o botão ficou indisponível, como em "Salvar", sem um anúncio do andamento;
  - num navegador que não dá foco ao botão clicado, como o Safari, não há foco para manter.

## Alteração de 2026-12-28: tentar restaurar de novo e o foco ao fechar uma mensagem

R61 e R72 do `ROADMAP.md`. Mudam os cenários 21 e 22, o FR-014, o FR-040 e o FR-041 da [spec](./spec.md); o cenário 43 e o FR-021 da [002](../002-transacoes/spec.md); o FR-004 da [004](../004-contas/spec.md); e o FR-043 da [006](../006-importacao-de-transacoes/spec.md).

**Motivo**: o item excluído só existe na mensagem de "Desfazer". Se a restauração falhava, a mensagem dizia "Não foi possível salvar a transação.", sumia em 5 s, e o item se perdia. E, com um diálogo aberto, clicar em "Fechar" na mensagem punha o foco na página: o Tab chegava ao menu de trás, e Esc fechava o diálogo com o que foi digitado (medido).

### Conferência com as regras

- F1: as duas regras ficam onde já se decide por todas as páginas, `shared/row-saving/` e `core/providers/`. F4: só o `MatSnackBar`, sem componente próprio.
- Contrato: nada muda na API nem nos pedidos. Segurança: a mensagem não mostra detalhe interno; no 5xx, a frase da página substitui a genérica da API. Dependência nova: nenhuma.
- Performance: um ouvinte de `mousedown` para a aplicação toda, sem detecção de mudanças.

### Mudança

- **`row-saving.ts`**: `restore` deixa de usar o `save` e passa a separar a recusa (4xx, com `showError`) da falha que pode passar (sem status ou 5xx), que abre "Tentar de novo" e envia o mesmo pedido outra vez. O texto da falha passa a ser obrigatório.
- **Páginas de contas, categorias e transações**: passam "Não foi possível restaurar …", como a de layouts já fazia.
- **`material.providers.ts`**: um `mousedown` numa mensagem é cancelado, e com isso o navegador não tira o foco de onde está. O clique continua valendo.

### Decisões

- **"Tentar de novo" só quando repetir pode resolver.** Numa recusa, os mesmos dados seriam recusados outra vez.
- **O risco de duplicar é aceito.** Sem resposta, a tela não tem como saber se a API registrou. Medido na cópia: se só a resposta se perde, a segunda tentativa cria outra transação igual, e as duas aparecem na lista. É raro, porque a API precisa cair entre gravar e responder, e "Salvar" já tem o mesmo risco. Descartado: conferir a lista antes de reenviar, porque nada na resposta diz que a transação encontrada é a restaurada; e um identificador enviado pelo front, que resolveria de vez, mas muda o contrato da API.
- **10 s, e não uma mensagem sem prazo.** O `MatSnackBar` só tem um botão, então sem prazo ela ficaria sobre a página até a próxima. Cada falha a traz de volta por mais 10 s.
- **Não levar o foco, em vez de devolvê-lo.** Devolver pediria saber de onde ele saiu, em cada diálogo e em cada mensagem. A regra única cobre as 18 mensagens de hoje e as novas. O custo é não poder selecionar o texto delas com o mouse.

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `row-saving.spec.ts` | a recusa, com e sem motivo, só com "Fechar"; sem resposta e com 500, "Tentar de novo" quantas vezes for preciso, com o andamento e uma só recarga no fim (FR-040) |
| `accounts-page`, `categories-page`, `transactions-page` e `layouts-page` (`.spec.ts`) | a frase de cada página e os mesmos dados no segundo pedido (FR-040, 002 FR-021, 006 FR-043); em contas, a segunda tentativa depois da troca de tela avisa a tela aberta (002, cenário 42) |
| `material.providers.spec.ts` | o clique na mensagem, no botão ou no texto, não leva o foco; fora dela, nada muda (FR-041) |

**Testes de hoje que mudam de expectativa**, porque fixam a mensagem que sai:

- em contas e em categorias, "when undoing fails": o erro 500 e a falta de resposta passam à frase nova com "Tentar de novo", e o motivo da API passa a ser verificado com um 400;
- em transações, "should show a fallback message and not reload when undoing fails" e os três casos do cenário 42: a frase nova e, no 500 e sem resposta, "Tentar de novo";
- em layouts, "should show why the restoration was refused": usa um 404 com motivo, no lugar da falta de resposta;
- em `row-saving.spec.ts`, o teste da recusa vira dois casos, e os outros passam a informar a frase da falha.

Em todos, continua verificado que a lista não recarrega.

**Prova numa cópia do front**: com os testes novos e o código de hoje, 16 de 367 falham. Com a solução, a suíte completa passa com 1.884 testes (eram 1.872), com lint e build limpos (inicial de 664,50 para 666,61 kB). No navegador: a API fora do ar com três tentativas, uma delas depois de ir a Contas; a recusa 404; os 10 s; e o foco depois de "Fechar" em "Nova conta" e em "Excluir 1 transação?", este com um 500 de verdade.

**Execução**: os 16 testes previstos falharam antes do código. Suíte com 81 arquivos e 1.884 testes, lint, build (inicial 666,61 kB) e Prettier limpos.

**Teste de uso** (`end-user`, 2026-12-28, no banco em memória, já removido), numa aba em que os dois primeiros envios de cada ação falhavam: transações, categorias e layouts voltaram uma vez só, com os mesmos dados; a de "Cinema", a partir de Contas, com o saldo atualizado sozinho; o duplo clique em "Tentar de novo" contou como um; e o foco ficou no diálogo, com o nome digitado. O que mais o incomodou são limites aprovados: depois dos 10 s, ou de outra exclusão, o item se perde sem aviso, e a mensagem não diz qual é. Está no `ROADMAP.md`, "Para decidir".

**Revisão final** (`reviewer`, 2026-12-28): aprovada, com dois achados baixos, corrigidos depois sem uma nova rodada: o nome de uma seção numa tarefa e um caminho repetido no `save`.

### Riscos

- **O jsdom não move o foco no clique.** O teste confere que o `mousedown` é cancelado; o foco foi conferido no navegador.
- **Limites aceitos**, apontados pelo `scenario-finder`:
  - a mensagem não diz qual item falhou. Com duas exclusões seguidas, a falha da primeira pode tomar o lugar do "Desfazer" da segunda, como qualquer mensagem já faz;
  - "Tentar de novo" não cancela uma exclusão em preparo no clique; quem a cancela é a recarga da lista, quando a restauração dá certo (FR-028);
  - uma transação restaurada que não atende aos filtros em uso não aparece na lista, sem aviso, como já é hoje com "Desfazer".

**Aprovação**: spec e plan aprovados pelo usuário em 2026-12-28, com o risco de duplicar, os 10 s, o texto da mensagem que não se seleciona com o mouse, os testes de hoje que mudam e a mudança só no FR-004 da 004.

## Alteração de 2026-12-28: o nome do item nas mensagens

Entra o FR-042 da [spec](./spec.md), e mudam os cenários 6, 18 e 21, o FR-013, o FR-032 e o FR-040: as mensagens de excluir e restaurar dizem o nome do item, também quando a restauração é recusada, e a recusa do destino diz que nada foi excluído nem movido. Com isso, deixa de valer o primeiro limite aceito da seção acima, "a mensagem não diz qual item falhou". O motivo, as decisões e as tarefas estão no [plan da 002](../002-transacoes/plan.md) ("o nome do item nas mensagens e as listas do diálogo").

## Alteração de 2026-12-29: perguntar antes de fechar sem salvar

**Motivo**: Esc, um clique fora e o "Voltar" do navegador fechavam o diálogo de criar ou editar e perdiam o que foi digitado, sem aviso (medido em "Nova transação"). O `ROADMAP.md` citava só o "Voltar"; Esc e o clique fora perdem o mesmo e pedem menos para acontecer, porque basta errar o clique. Entram os cenários 23 e 24, o FR-043 e o SC-016 da [spec](./spec.md), que valem também para contas, transações e layouts; mudam o cenário 10 e o FR-016 da 002, o FR-004 da 004, a "Saída", o FR-023 e o FR-038 da 006 e um caso-limite da 007.

### Conferência com as regras

- F1: a regra fica em `shared/`, porque os diálogos são de três features e do próprio `shared/`. O `confirm-dialog`, que era da importação, vai junto, sem mudar. F2: nenhuma rota muda de endereço. F4: `MatDialog` e guards do Router, sem componente novo.
- Contrato: nada muda na API nem nos pedidos. Segurança: o que foi digitado continua só na memória do diálogo. Dependência nova: nenhuma.
- Performance: os valores só são comparados quando a pessoa tenta sair. O pacote inicial fica igual (666,44 kB; eram 666,61).

### Mudança

- **`shared/unsaved-changes/unsaved-changes.ts`**: `unsavedChanges(valores)`, que cada diálogo chama ao abrir, guarda os valores da abertura e diz se algo mudou; `FORM_DIALOG`, a configuração com que as cinco páginas abrem os diálogos, pergunta no Esc e no clique fora (`closePredicate`) e impede que o Material feche o diálogo no "Voltar" antes da pergunta (`closeOnNavigation: false`).
- **`shared/unsaved-changes/leave-form.guard.ts`**: o `canDeactivate` de Transações, Contas, Categorias e Layouts. Pergunta se algo mudou e, ao sair, fecha o diálogo.
- **`shared/confirm-dialog/`**: o componente que era de `transaction-import/components/` e, em `ask-to-leave.ts`, a parte da pergunta de saída que o guard da importação e o novo têm em comum (não fechar com a troca de endereço, e dar lugar à do "Voltar" seguinte).
- **`leave-import.guard.ts`**: usa `askToLeave` e fecha também o diálogo do layout, com uma pergunta só.

### Decisões

- **Comparar os valores, e não usar o `dirty` do formulário.** A cor e a definição de leitura não o marcam, e ele continua marcado depois de a pessoa desfazer a mudança. A data é comparada pelo dia: a de hoje começa com a hora, e o calendário devolve só o dia.
- **"Fechar sem salvar?", e não "Descartar as alterações?".** Num item novo não há alterações, e a Leitura da importação já tem o botão "Descartar alterações", que desfaz outra coisa e fica atrás do diálogo "Salvar layout".
- **A configuração vai em cada `open`, e não como padrão da aplicação.** Como padrão, o módulo do diálogo entraria no pacote inicial: medido, 696,48 kB, quase o limite de 700. Além disso, os diálogos de excluir não precisam dela.
- **O foco volta ao campo pelo próprio diálogo.** O Material devolve o foco a quem o tinha quando a pergunta abre, mas o clique fora já o tirou do campo, e o segundo "Voltar" já o tirou da primeira pergunta. O diálogo guarda o último campo que teve o foco e o informa à pergunta.
- **Fechar a aba avisa também durante o "Salvar"**, porque o navegador pode cortar o pedido no caminho.
- **Na importação, a pergunta da saída é sempre a dela.** Com um arquivo escolhido, há mais a perder que o layout, e duas perguntas seguidas cansam.

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `unsaved-changes.spec.ts` (novo) | Esc e clique fora: fechar sem mudança, ou com ela desfeita, perguntar com mudança e não ter efeito durante o "Salvar"; ficar, com o foco no campo; "Descartar"; "Cancelar"; a aba (FR-043, SC-016) |
| `leave-form.guard.spec.ts` (novo) | com o Router e o diálogo reais: sair sem perguntar, perguntar, descartar, ficar com o histórico intacto, "Voltar" repetido, "Avançar", a mesma página com outro endereço, a pergunta do Esc já aberta e o "Salvar" em andamento (FR-010, FR-043) |
| `leave-import.guard.spec.ts` | uma pergunta só com o diálogo do layout aberto, descartar e ficar (006, FR-023) |
| `transaction-form`, `name-color-form` e `layout-dialog` (`.spec.ts`) | o que conta como mudança em cada campo, a data pelo dia e a definição de "Editar layout" |
| `app.routes.spec.ts` | o guard nas três páginas |

**Testes de hoje que mudam de expectativa**, porque fixam a configuração exata de abertura ou a rota sem guard:

- em `accounts-page`, `categories-page` (dois em cada), `transactions-page` (três) e `layouts-page` (um), a abertura do diálogo passa a exigir também o `FORM_DIALOG`; em `import-page`, a função que abre o diálogo de layout o confere;
- em `transaction-import.routes.spec.ts`, "with no guard" passa a exigir o guard novo na página de layouts;
- `confirm-dialog.spec.ts` muda de pasta, e o `MatDialog` falso de `leave-import.guard.spec.ts` ganha a lista de diálogos abertos, sem outra mudança.

**Prova numa cópia do front**: a suíte completa passa com 1.973 testes (hoje são 1.922), com lint, build e Prettier limpos. Só com os nomes e os tipos, sem o comportamento, 35 falham. No navegador, no banco em memória: Esc, clique fora e clique duplo fora; "Voltar" uma e duas vezes, ficando e descartando; o foco de volta ao campo; a lista de opções aberta; a definição de "Editar layout"; a importação com "Novo layout" aberto, também com a resposta do "Salvar" chegando durante a pergunta; e "Voltar" com a API pausada.

**Execução**: os 35 testes previstos falharam antes do código. Suíte com 85 arquivos e 1.976 testes, contados os três que a revisão final pediu, lint, build (inicial 666,44 kB) e Prettier limpos.

**Teste de uso** (`end-user`, 2026-12-29, no banco em memória, já removido): os sete passos funcionaram, nos quatro diálogos e na importação com "Novo layout" aberto. Depois de "Continuar editando", o que ele digitou caiu no campo certo. O que mais o incomodou foi a aparência: "Descartar" chama mais atenção que o botão que preserva, e este tem um nome em cada pergunta. Está no `ROADMAP.md`, "Para o novo visual".

**Revisão final** (`reviewer`, 2026-12-29): aprovado, com um achado médio e três baixos, todos resolvidos sem uma nova rodada:
- em "Editar layout", o caractere digitado em "Outro" contava como mudança mesmo depois de o separador voltar ao que era. A comparação passou a ser a mesma de "Configuração salva" (`comparableReading`, em `reading-draft.ts`);
- na importação, com um diálogo de layout aberto, recusar a saída depois de um segundo "Voltar" perdia o foco do campo. A pergunta da importação passou a devolvê-lo, como a dos outros diálogos;
- faltavam o teste do aviso da aba durante o "Salvar" e a frase da aba no `design.md`.

### Riscos

- **Um diálogo de editar novo que não use o `FORM_DIALOG` volta a perder sem aviso.** A skill `scaffold-feature` passa a dizer como abri-lo.
- **O jsdom não calcula em que botão o foco começa.** "Continuar editando" foi conferido no navegador.
- **Limites aceitos**, apontados pelo `scenario-finder`:
  - o mesmo valor escrito de outro jeito e a escolha que a página esvaziou contam como mudança, e a pergunta aparece a mais;
  - abrir a pergunta tira o foco do campo, e um obrigatório vazio já mostra o erro dele quando a pessoa volta;
  - se um "Salvar" ficou sem resposta mas a API gravou, "Descartar" fecha sem dizer isso, como "Cancelar" já faz;
  - se o "Salvar" do layout termina com a pergunta da importação aberta, quem fica volta à página sem o foco num campo.

**Aprovação**: spec e plan aprovados pelo usuário em 2026-12-29, com o texto "Fechar sem salvar?", a pergunta única na importação e os testes de hoje que mudam de expectativa.

## Alteração de 2026-12-30: 10 segundos para desfazer e a pergunta na mesma página

**Motivo**: no teste de uso dos filtros no endereço ([007](../007-navegacao/plan.md)), o `end-user` perdeu uma transação porque o "Desfazer" sumiu em 5 s, e o que mais o confundiu foi o "Voltar" que trocava os filtros por trás de "Nova transação" aberta, sem perguntar. Isso ficou mais comum: clicar no menu na página aberta agora cria um passo no histórico. Mudam, na [spec](./spec.md), os cenários 6 e 24, os "Casos-limite", o FR-013, o FR-043, o SC-004 e o SC-016; na [002](../002-transacoes/spec.md), os cenários 10 e 14, o FR-020 e o SC-004; o cenário 6 da [004](../004-contas/spec.md); o FR-043 da [006](../006-importacao-de-transacoes/spec.md); e dois casos-limite da [007](../007-navegacao/spec.md). Feature pequena, só no front.

### Conferência com as regras

- F1: a regra continua em `shared/unsaved-changes/`. F2: nenhuma rota muda de endereço. F4: opções do Router e do `MatSnackBar`, sem componente novo.
- Contrato: nada muda na API nem nos pedidos. Segurança: o que foi digitado continua só na memória do diálogo. Dependência nova: nenhuma.
- Performance: nenhum pedido a mais. O pacote inicial fica igual (666,46 kB).

### Mudança

- **`leave-form.guard.ts`**: `LEAVE_FORM`, o que a rota de uma página com diálogo de criar ou editar recebe: o `leaveFormGuard`, que não muda, e a regra de quando ele roda na mesma página (`runGuardsAndResolvers`): só no "Voltar" e no "Avançar", e nunca com um "Salvar" em andamento. As quatro rotas passam a usá-lo.
- **`row-deletion.ts`, `transactions-page.ts` e `layouts-page.ts`**: a mensagem com "Desfazer" dura 10 s.

### Decisões

- **O diálogo sem mudanças fecha, em vez de continuar aberto como hoje.** É o que Esc e o "Voltar" que sai da página já fazem, e a regra passa a ser uma só, qualquer que seja o destino.
- **Com um "Salvar" em andamento, o diálogo continua aberto, como hoje.** A resposta chega nesta mesma página; fechá-lo perderia o que foi digitado se a API recusasse.
- **O que a própria página muda no endereço não conta.** A lista de layouts vai sozinha para a última página quando a dela fica vazia, e as listas gravam os filtros. Com a opção pronta do Router (`paramsOrQueryParamsChange`), essas mudanças fechariam o diálogo ou perguntariam: medido, três testes falham, contado o do "Salvar" em andamento. Por isso a regra é uma função. Ela usa `inject`, que o Router instalado (21.2) aceita ali, embora a documentação do tipo não o diga; os testes do guard quebram se isso mudar.
- **A opção e o guard vão juntos numa constante.** Uma página nova que esquecesse a opção perderia a pergunta sem nenhum erro.
- **10 s, como "Tentar de novo".** Sem prazo, a mensagem ficaria sobre a página; e mais tempo não evita o que também a tira da tela, que é outra mensagem.

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `leave-form.guard.spec.ts` (+8) | na mesma página: perguntar e ficar, com o endereço, o texto e o foco como estavam; descartar; "Voltar" repetido; "Avançar" que volta ao endereço em uso; "Voltar" para um endereço igual; sem mudanças; durante o "Salvar"; e a página que corrige o próprio endereço, com e sem algo digitado (FR-010, FR-043) |

**Testes de hoje que mudam de expectativa**:

- "should keep the dialog, without asking, when the page before is the same one with another address", do guard, dá lugar aos novos: a regra é a contrária;
- nove verificações da mensagem com "Desfazer" passam de 5 para 10 s: duas em `accounts-page`, `categories-page`, `transactions-page` e `row-deletion`, e uma em `layouts-page` (`.spec.ts`);
- as quatro que conferem o guard nas rotas, em `app.routes.spec.ts` e `transaction-import.routes.spec.ts`, passam a exigir o `LEAVE_FORM` inteiro.

**Prova numa cópia do front**: com o comportamento de hoje, falham 17 testes: quatro dos novos e os 13 que mudam de 5 para 10 s ou conferem as rotas. Com a solução, a suíte passa com 2.046 testes (hoje são 2.039), com lint, build e Prettier limpos. No navegador, com um banco em memória: em Transações e em Contas, "Voltar" para outros filtros com algo digitado, ficando (com o texto da busca) e descartando; em Transações, também duas vezes seguidas e com a pergunta do Esc já aberta; o diálogo sem mudanças; o foco de volta ao campo, com a digitação a continuar; o "Salvar" com a API pausada, que terminou na mesma página; e a mensagem de excluir, que ficou 10 s.

**Execução**: os 17 testes previstos falharam antes do código. Suíte com 86 arquivos e 2.046 testes, lint, build (inicial 666,46 kB) e Prettier limpos.

**Teste de uso** (`end-user`, 2026-12-30, no banco em memória, já removido): os oito passos funcionaram. Aos 7 s ainda deu para desfazer, e o tempo da mensagem pareceu bom; a pergunta não apareceu quando não devia, e o texto e o foco continuaram como estavam. O que mais o incomodou foi um limite aceito: excluir duas transações seguidas deixa desfazer só a segunda, sem aviso. Também notou que o primeiro clique em "Desfazer" com um diálogo aberto só fecha o diálogo, outro limite.

**Revisão final** (`reviewer`, 2026-12-30): aprovado, com dois achados baixos, resolvidos sem uma nova rodada. O SC-016 ainda abria a exceção do "Salvar" para qualquer "Voltar", e o "Voltar" entre duas visitas iguais não tinha teste. Com ele, a suíte passa a ter 2.047.

### Riscos

- **Limites aceitos**, apontados pelo `scenario-finder`:
  - um diálogo aberto logo depois de excluir cobre a mensagem, e "Desfazer" não aceita clique até ele fechar (medido). Já era assim, mas em 10 s é mais fácil acontecer. Pôr a mensagem na frente pediria mudar a ordem das camadas do Material;
  - outra exclusão ainda toma o lugar da primeira mensagem, como já estava decidido;
  - um "Voltar" que fecha o diálogo aberto por "Editar" troca a lista, e o foco não tem a linha para onde voltar. Entrou nos pontos fracos de acessibilidade da spec;
  - com duas visitas iguais seguidas no histórico, o "Voltar" entre elas não muda nada;
  - um layout, uma conta ou uma categoria restaurados com a importação aberta só aparecem nela ao abri-la de novo, como o que muda em outra aba.

**Aprovação**: spec e plan aprovados pelo usuário em 2026-12-30, com o diálogo sem mudanças que passa a fechar, o "Salvar" em andamento como hoje e os testes que mudam de expectativa.

### Tarefas

- [X] T047 Testes que falham: o guard, as quatro rotas e as nove verificações da mensagem (FR-013, FR-043)
- [X] T048 `LEAVE_FORM`, as quatro rotas e os três pontos da mensagem
- [X] T049 Suíte, lint, build e Prettier
- [X] T050 Teste de uso com o `end-user`, no banco em memória
- [X] T051 `docs/design.md` ("Mensagens" e "Diálogos"), a skill `scaffold-feature`, `ROADMAP.md` e `CHANGELOG.md`
- [X] T052 Revisão final do `reviewer`
