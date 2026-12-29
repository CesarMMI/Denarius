# Plano: Painel de relatórios

**Spec**: [spec.md](./spec.md) · **Entregue em**: `257afad`, e o chip e o divisor da lista de transações em `2171566` · **Contrato consumido**: [back/docs/features/003-relatorios/contracts/reports-api.yaml](../../../../back/docs/features/003-relatorios/contracts/reports-api.yaml)

## Conferência com as regras

- Organização (F1): feature nova `src/app/reports/` com `pages/ components/ services/ types/ testing/`; URLs e parâmetros só em `services/reports.service.ts`; a `ReportsPage` é dona dos cinco `httpResource`s e os blocos são de apresentação (input `Resource`, output `retry`, sem HTTP). Peças compartilhadas vêm de `shared/` (`page-header`, `month-field`, `date-utils`).
- Contrato (F2 e IV): consome `GET /api/reports/{summary,expensesByCategory,incomeVsExpense,cumulativeExpenses,transactions}` como o contrato define; `types/report.ts` o espelha. A mudança na API foi pedida junto e entregue antes no back, de forma aditiva.
- Rotas (F2): `/reports` é nova, lazy a partir de `app.routes.ts`; nada é renomeado.
- Banco (F3): nenhuma dependência de schema (a migration `AddTransactionDateIndex` do back só adiciona um índice).
- Material (F4): `mat-card`, spinner, botões, tabela e ícones, tokens `--mat-sys-*`; cores dos gráficos resolvidas desses tokens para o esquema em uso. Código próprio: a grade CSS e o `report-card`.
- Segurança (II): nomes de categoria interpolados com `{{ }}`, sem `innerHTML` nem `bypassSecurityTrust*`.
- Performance (III): SC-005; o Chart.js só carrega com a rota (bundle inicial ~630 kB, aviso do budget em 700 kB); estilos de componente abaixo do budget de 4 kB.
- Dependência nova: `ng2-charts@10.0.0` e `chart.js` 4.x, pedidos para a feature, adicionados por `ng add ng2-charts`; é a versão mais recente compatível com o Angular 21 (a 11.x exige o 22).
- Chip e divisor na lista de transações (2026-11-07): só `reports/components/transactions-list` (apresentação, sem HTTP); reaproveita `shared/mat-chip-color`, sem rota, banco nem dependência novos; consome o `color` que o back já entrega (F2 e IV); a descrição, que vem do usuário, continua interpolada com `{{ }}`, e a cor só chega à diretiva (II); sem requisição nova, e o conjunto de linhas "mesmo dia" é um `computed` sobre as dez exibidas (SC-009).

## Mudanças

- **Telas e componentes**: `reports/pages/reports-page` (mês + cinco `httpResource`s + grade) e, em `components/`, `report-card` (card, título e estados de carregamento/vazio/erro), `summary-cards`, `expenses-by-category-chart`, `income-vs-expense-chart`, `cumulative-comparison-chart` e `transactions-list`. `reports.routes.ts` provê `provideCharts(withDefaultRegisterables())`.
- **Serviços e tipos**: `ReportsService` (um método por relatório, devolvendo `{ url, params }`), `ChartThemeService` (cores do tema por esquema de cores), `types/report.ts`.
- **Fora de `reports/`**: link "Relatórios" primeiro na sidenav (`app.ts`); `toMonthKey` e `currentMonth` (São Paulo) em `shared/date-utils`; `?month=YYYY-MM` na página de transações (FR-013).
- **`docs/design.md`**: sem mudança para o painel: os cards, as cores dos gráficos e os estados por bloco já estão nas seções Layout, Cor e Estados e feedback.
- **Chip e divisor por dia (2026-11-07)**: em `transactions-list.{ts,html,scss}`, `<mat-chip [appMatChipColor]="transaction.color">` com `description ?? categoryName` no lugar do texto e da linha da categoria, e a classe `same-date` nas linhas seguidas do mesmo dia, que tira o divisor como em `transactions-table`. `types/report.ts` ganha `MonthlyTransaction.color: string`, e `testing/report-fixtures.ts` ganha `color: '#43A047'` por padrão. O `docs/design.md` não muda: o chip segue o padrão já documentado.

## Decisões

Detalhes e alternativas em [research.md](./research.md).

- **Chart.js na rota lazy**: o provider sai do `app.config.ts` (onde o schematic o põe) para `reports.routes.ts`, para não pesar o bundle inicial.
- **Um `httpResource` por bloco, na página**: cada bloco tem carregamento, erro e nova tentativa próprios (FR-008) sem HTTP em `components/` (F1).
- **Cores**: despesa `error`, receita `tertiary`, "Outras" `outline`; linhas da comparação acumulada `primary`/`secondary`, decisão do dono no bug `chart-theme-teste-tokens-desatualizados` (FR-010).
- **Rosca e lista**: a página reduz a cinco fatias e dez linhas o que a API devolve; o back não muda.
- **Chip**: reaproveitar `MatChipColor`, o mesmo visual da tabela de Transações; `description ?? categoryName` basta porque o back normaliza descrição em branco para `null`. **Corte (FR-019)**: texto em `span.label` dentro do chip, com as reticências no `.label`; o jsdom não mede layout, então o teste confere só a estrutura. **Divisor (FR-018)**: `computed` `sameDate` sobre `latest()`, pelo `date.slice(0, 10)` (data exibida em UTC), sem extrair a regra para `shared/` para não mexer em `transactions-table` (FR-021). **Tipo**: `color: string` não nulo, como no contrato.

## Testes previstos

Vitest com `HttpTestingController` para service e página, `resourceFromSnapshots` para os blocos e uma diretiva fake `canvas[baseChart]` (`testing/fake-chart.ts`) para o Chart.js não desenhar no jsdom. Um `*.spec.ts` ao lado de cada arquivo novo, mais `DateUtils` e o `app.spec.ts` (link novo):

- Service e página: URLs e parâmetros por relatório; mês inicial, troca por seletor e botões, cada bloco carregado uma vez; "Tentar novamente" recarrega só o bloco (FR-001, FR-002, FR-008, SC-002, SC-003).
- Cards: valores, setas e cores semânticas, taxa sem receitas, sem comparação (FR-003, FR-009).
- Gráficos: no máximo cinco fatias e "Outras" (FR-004); doze meses com zeros (FR-005); séries da linha (FR-006); cores (FR-010, SC-004); tooltips em BRL.
- Lista: dez linhas, ordem, título com a contagem, "Ver todas" com `?month=` (FR-007, FR-013).
- Estados vazio, de carga e de erro de cada bloco; `ChartThemeService` nos dois esquemas.
- **Chip e divisor** (em `transactions-list.spec.ts`, fixture com `color` primeiro): texto do chip (descrição, ou categoria sem descrição); nenhum elemento `.category` na coluna de descrição; cor por categoria (SC-006), comparando com uma instância de `MatChipColor` da mesma cor, porque a diretiva grava `--mat-chip-*` em `light-dark(...)` e não o `#RRGGBB`; `same-date` entre linhas do mesmo dia (inclusive com horários diferentes), ausente entre dias diferentes e numa linha só, considerando só as dez exibidas (SC-007); o texto em `span.label` dentro do chip. Só os testes de `column('description')` mudaram, porque a linha da categoria saiu.

## Verificação

`npx ng test --watch=false`, `npm run lint` e `npm run build` sem erro nem aviso de budget; o "Initial total" fica em ~630 kB. Manual, com a API de relatórios no ar e dados de vários meses (seed do quickstart do back, removido; ver `8b26163`): a página abre no mês atual com os cinco cards; barras com doze meses e meses vazios; linha do mês parando em hoje; "Mês anterior" recarrega cada bloco uma vez e "Ver todas" abre as transações filtradas; um mês sem dados mostra os estados vazios; com a API parada, cada bloco mostra seu erro e só o bloco tentado recarrega; em 1366×768 nada rola além da lista, abaixo de 1200 px a grade empilha, e o modo escuro redesenha os gráficos. Chip e divisor: visual, com a API no ar, chip na cor da categoria sem a linha menor, divisor só entre dias, e descrição de 255 caracteres cortada dentro do chip, sem rolagem horizontal (SC-008); na aba de rede, as mesmas requisições de antes (SC-009).

## Alteração de 2026-12-25

O plano está no [plan de transações](../002-transacoes/plan.md), "Alteração de 2026-12-25", porque as três features mudam juntas.

## Alteração de 2026-12-29: a spec só com o que vale hoje

Pela regra "A spec diz o que vale hoje" do `AGENTS.md`, antes de guardar o mês e os filtros no endereço. Só documentação: nenhum comportamento muda. A [spec](./spec.md) era o texto original com uma alteração no fim; agora é um texto só, por assunto. As seções acima deste plano e o [research](./research.md) citam a spec como ela era na data deles; a última versão com a alteração é a do commit `331496b`.

O que ficou manteve o número. O que saiu, e onde está a regra de hoje:

| Saiu | Hoje |
| --- | --- |
| FR-015 (transação sem descrição) | FR-022 e o caso-limite da transação antiga |
| FR-020 (o que a lista manteve ao ganhar o chip) | FR-007 e FR-008 |
| FR-021 (a tabela de Transações e o back sem mudança) | valia só para a entrega do chip e do divisor |

Decisões:

- **Os cenários ganharam números** (1 a 15), que não tinham, para poderem ser citados.
- **Quatro ajustes, sem mudar a tela**: o "Recarregar" do cabeçalho, que a spec não citava, entrou no FR-002 e no "Fluxo e estados"; o cenário 10 e o FR-007 não dizem mais que a lista mostra a categoria, porque o FR-014 e o FR-016 já dizem que ela aparece só na cor do chip; o FR-013 e o cenário 11 não falam mais de filtros "visíveis", porque eles estão sempre à vista; e o SC-009 diz a regra em vez de comparar com antes do chip.
