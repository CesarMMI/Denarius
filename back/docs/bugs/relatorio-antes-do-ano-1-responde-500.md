# relatorio-antes-do-ano-1-responde-500

Item R24 do `ROADMAP.md`.

## Sintoma

Reproduzido em 2026-12-26 em `13c5594`, por HTTP, com um banco descartável e vazio:
- **Esperado:** 400 com o motivo, como nos outros pedidos que a API não consegue atender.
- **Observado:** 500 "Ocorreu um erro inesperado.", em 10 de 64 pedidos nas bordas do calendário:
  - `summary` e `cumulativeExpenses` com `month=0001-01`;
  - `incomeVsExpense` quando a série começa antes de `0001-01`: com 12 meses, de `0001-01` a `0001-11`; com 24, até `0002-11`.
- `expensesByCategory` e `transactions` funcionam em todos os meses, e `9999-12` funciona nos cinco relatórios.

## Causa raiz

- `back/src/Denarius.Application/Shared/YearMonth.cs:24`: `AddMonths` usa `DateOnly.AddMonths`, que lança `ArgumentOutOfRangeException` fora de 0001-01 a 9999-12. O `GlobalExceptionHandler` trata essa exceção como inesperada.
- Recuam meses `GetMonthlySummaryUseCase.cs:12`, `GetCumulativeExpenseComparisonUseCase.cs:11` (o mês anterior) e `GetIncomeVsExpenseUseCase.cs:10` (o começo da série).
- O mês pedido é válido, então a ligação da query o aceita. Nenhum teste passava das bordas do calendário.

## Correção proposta

Aprovada pelo usuário em 2026-12-26.

1. **`YearMonth.AddMonths` recusa o mês que não existe**, com uma `AppException` (400): "O período pedido inclui meses fora do calendário, que vai de 0001-01 a 9999-12.". É um só lugar, e vale para os três relatórios.
2. **Conferido numa cópia**, com os mesmos 64 pedidos: os 10 passam a 400, e os outros 54 respondem o mesmo.
3. **Contrato (B2):** compatível, porque nenhum contrato promete o 500. O `reports-api.yaml` passa a dizer que o 400 inclui esse caso (2.1.0), e a spec 003 ganha a regra, porque a SC-003 pede zeros para um mês válido sem movimentação.
4. **Alternativa descartada:** tratar os meses que não existem como zerados. O resumo traria a comparação com um mês inexistente, e a série, menos meses do que o pedido (contra o FR-010).

## Correção aplicada

- `YearMonth.AddMonths` confere os limites do calendário. Commit: `98f8206`. Falhavam antes: `YearMonthTests.AddMonths_OutsideTheCalendar_IsRefused`, `Execute_FirstMonthOfTheCalendar_*` (resumo e acumulado) e `GetIncomeVsExpenseUseCaseTests.Execute_SeriesStartingBeforeTheCalendar_IsRefused`.

## Verificação

- Reprodução por HTTP: os 10 pedidos respondem 400 com a mensagem, e os outros 54 respondem o mesmo de antes.
- Suíte completa: 423 + 425 + 470 + 482, todos passando.
