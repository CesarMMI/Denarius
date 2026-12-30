# Plano: Relatórios financeiros

**Spec**: [spec.md](./spec.md) · **Entregue em**: `9a4452a`, com a alteração dos lançamentos futuros em `916b9cc` e a cor da categoria nas transações do mês em `876417c` · **Contrato**: [contracts/reports-api.yaml](./contracts/reports-api.yaml) · **Pesquisa**: [research.md](./research.md)

## Conferência com as regras

- Camadas (B1): as regras dos relatórios ficam no Application, que depende só do `Domain` e do `TimeProvider` da BCL; o `Infrastructure` implementa as consultas; o `ReportsController` só faz binding e validação e delega.
- Compatibilidade da API (B2): aditiva. Um controller novo com cinco rotas `GET`; `TransactionType` ganha atributos de JSON (`in`/`out`) sem afetar corpos existentes, e o `type` da query da listagem continua com binding sem diferenciar maiúsculas. A cor da categoria em `transactions` é um campo novo, obrigatório e não nulo, só na resposta, o que também é aditivo.
- Migrations (B3): `AddTransactionDateIndex` cria `IX_Transactions_Date` no `Up()` e o remove no `Down()`, sem tocar dados; rollback verificado em banco descartável.
- Segurança (II): `month` e `months` validados antes de qualquer caso de uso (`YearMonth.TryParse`, `[Range]`), com 400; consultas em LINQ; sem dado financeiro em logs; sem dependência nova.
- Performance (III): SC-002 por `GROUP BY`/`SUM` no PostgreSQL, só sobre os meses pedidos, com o índice em `Date`. A cor vem do mesmo `Join` com `Category`, sem consulta por item (SC-010).

## Mudanças

- **Domínio**: quatro consultas novas no `ITransactionRepository`. Sem entidade nova: os relatórios só leem `Transaction` e `Category` (o tipo vem do sinal do valor).
- **Aplicação**: `IO/Reports` (`YearMonth` e os inputs e outputs de cada relatório) e um caso de uso por relatório em `UseCases/Reports` (`GetMonthlySummary`, `GetExpensesByCategory`, `GetIncomeVsExpense`, `GetCumulativeExpenseComparison`, `ListMonthlyTransactions`), com as regras da spec; "hoje" vem de um `TimeProvider` injetado, convertido para America/Sao_Paulo.
- **Infraestrutura**: as quatro consultas em `TransactionRepository` e a migration do índice em `Transactions.Date` (`timestamp with time zone`, dias à meia-noite UTC).
- **API**: `ReportsController` em `api/reports` (`summary`, `expensesByCategory`, `incomeVsExpense`, `cumulativeExpenses`, `transactions`), descrito em `contracts/reports-api.yaml`. Contratos existentes inalterados (FR-017).
- **Lançamentos futuros (2026-10-09)**: só dois casos de uso mudaram, sem consulta, migration nem DTO novos. `GetCumulativeExpenseComparisonUseCase.Accumulate` estende a série do mês atual até a última despesa do mês (considerando só as chaves do mês acumulado), e `GetMonthlySummaryUseCase.ProjectAsync` soma `TotalExpense − expenseToDate` à projeção. Só as descrições do contrato mudaram.
- **Cor da categoria (2026-11-07)**: `ITransactionRepository.GetWithCategoryNameAsync` virou `GetWithCategoryAsync` e devolve `(Transaction, Category)`; `MonthlyTransactionOutput` ganhou `Color`, lido de `Category.Color.HexCode`; `ListMonthlyTransactionsUseCase` usa o método novo. Sem consulta, migration, rota ou parâmetro novo. O contrato foi entregue em `contracts/monthly-transactions-api.yaml` (só a operação e o schema alterados; juntado ao `reports-api.yaml` em 2026-12-26), que estende o `reports-api.yaml`.
- **Documentos vivos**: as convenções e regras gerais dos relatórios (mês `yyyy-MM`, entrada "Outras", série de meses) estão em [`docs/api.md`](../../api.md); o detalhe de cada relatório está nesta spec.

## Decisões

Detalhadas em [research.md](./research.md).

- Um endpoint e um caso de uso por relatório, controllers finos.
- Mês como `YearMonth` com `TryParse`, para o MVC devolver 400 antes do caso de uso.
- Somas e agrupamentos no banco, e não em memória, para cumprir o SC-002.
- Projeção: `round(expenseToDate × dias ÷ today.Day, 2) + despesa depois de hoje`. As duas somas vêm de consultas separadas, e uma gravação entre elas poderia errar a diferença numa resposta; o risco é aceito (único usuário, a próxima consulta corrige) ([research.md](./research.md#projeção)).
- Contrato da alteração de 2026-10-09 editado no mesmo arquivo, por ser só de significado (B2: compatível).
- Cor: o repositório devolve a `Category` inteira, como `SumExpensesByCategoryAsync` já faz, e o contrato novo fica em arquivo à parte, para não reescrever o da entrega anterior. Se o SC-010 reprovar, a alternativa é devolver só o nome e a cor ([research.md](./research.md)).

## Testes previstos

Escritos antes do código, vistos falhar.

- **Application.Tests**: cada caso de uso (mês vazio, só receita, só despesa, virada de mês e de ano, mês atual contra passado e futuro, divisão por zero, "Outras") e `YearMonthTests`.
- **Lançamentos futuros**: série até a última despesa, receita futura que não estende, despesa no último dia, mês seguinte ao atual, projeção com despesa futura, dia 1º sem despesa até hoje e último dia (SC-006, SC-007). Dois testes mudaram de expectativa porque o requisito mudou (`Execute_CurrentMonth_StopsAtTodayAndKeepsThePreviousMonthWhole` e `Execute_CurrentMonth_ProjectsTheExpenseToDateOverTheDaysElapsed`); o caso sem despesa futura continua coberto.
- **Cor da categoria**: teste novo em `TransactionRepositoryTests` (cor, nome e filtro de data; cor atual após `Category.Update`); `ListMonthlyTransactionsUseCaseTests` ajustado à tupla `(Transaction, Category)` e com `Color` por item; `ReportsControllerTests` conferindo que cada item serializa `color` e que os campos antigos ficam.
- **WebAPI.Tests**: `ReportsControllerTests` com binding, padrões, 400s e formato do JSON.
- **Infrastructure.Tests**: a tradução das consultas para SQL, no PostgreSQL descartável.

## Verificação

1. `dotnet test` com as quatro suítes verdes (exige o Docker).
2. Migration: aplicar, voltar para `AddTransaction` (só `IX_Transactions_CategoryId` resta) e reaplicar, num banco descartável.
3. Com a API no ar e um histórico conhecido, chamar os cinco relatórios e conferir os totais, a projeção e as séries à mão, incluindo os 400 (`month=2026-13`, `2026-9`, `09-2026`; `months=0`, `25`, `abc`) e o mês sem dados (zeros e `savingsRate` nulo).
4. SC-002: com 10.000 transações, cada relatório responde `200` em bem menos de um segundo.
5. Cor: com a API no ar, `GET /api/reports/transactions?month=2026-11` traz `color` igual à da categoria em `GET /api/categories` (SC-008), com os campos antigos inalterados (SC-009).
6. Mudar a cor de uma categoria e repetir a chamada traz a cor nova (FR-020).
7. SC-010: com o log do EF em `Information`, a chamada mostra uma só consulta, e o tempo fica em até 110% do anterior.

## Alteração de 2026-12-25: data como dia

**Spec**: cenário 7 de "Transações do mês", FR-024, SC-011 · **Contrato**: [reports-api.yaml](./contracts/reports-api.yaml) (2.0.0)

Só o relatório de transações do mês muda, no formato da data e na descrição sempre preenchida. É parte de uma entrega única com as transações e a importação: a conferência com as regras, as decisões, os riscos e as tarefas estão no [plano das transações](../002-transacoes/plan.md#alteração-de-2026-12-25-descrição-obrigatória-e-data-como-dia).

## Alteração de 2026-12-26: consultas numa interface própria

Refatoração, sem mudança na spec nem nos contratos (itens R25 e R26 do roadmap).

- **`IReportQueries`**, em `Application/Reports`, recebe as quatro consultas que estavam no `ITransactionRepository`, com um tipo com nome para cada resultado no lugar das tuplas. O `ReportQueries`, em `Infrastructure/Queries`, a implementa. A [pesquisa](./research.md#agregação-no-banco) tinha rejeitado essa interface porque todas as de repositório ficavam no `Domain`; a regra B1 agora separa os repositórios das entidades das consultas só de leitura.
- **Ordem no banco**: as despesas por categoria (maior valor, nome na ordem alfabética portuguesa, categoria mais antiga, id) e as transações do mês (data e registro mais recentes, id) saem ordenadas da consulta, com a mesma ordem de antes. O nome deixa de depender da cultura do servidor, e o empate total ganha uma ordem fixa.
- **Testes**: a ordem é conferida em `ReportQueriesTests`, contra o PostgreSQL; os dos casos de uso conferem que ela é mantida.

## Alteração de 2026-12-26: um só contrato

**Spec**: FR-022 · Item R27 do roadmap. As respostas da API não mudam.

- **Contrato**: o `monthly-transactions-api.yaml` (1.2.0 e 2.0.0) foi juntado ao `reports-api.yaml`, que passa de 1.1.0 a 2.0.0 e deixa de descrever a data com hora, a descrição anulável e a transação sem cor. O arquivo antigo está no histórico do git.
- **`MonthlyTransactionType`**: o relatório usava o enum do filtro da lista de transações, e o OpenAPI oferecia um `all` que ele nunca devolve. O enum próprio tem só `in` e `out`.
- **Verificação**: `OpenApiDocumentTests.ReportTransactions_AreEitherInOrOut`, e a comparação campo a campo do contrato com o OpenAPI gerado, sem diferenças.
