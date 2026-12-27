# dia-no-campo-mes

Item R54 do `ROADMAP.md`.

## Sintoma

- **Esperado**: no campo "Mês", escolher um dia na visão de dias aplica o mês daquele dia, o campo e a lista concordam, e "Limpar mês" aparece (001 FR-016; 002 FR-024 e cenário 21).
- **Observado**: o campo passa a dizer "12/2026", a lista continua com as 300 transações de todos os meses, e "Limpar mês" não aparece. Reprodução em Transações, com dados inventados: clicar em "Mês", depois no ano, no alto do calendário, e num dia.
- As specs anotavam o desvio como "não reproduzido".

## Causa raiz

- `month-field.html:17`: o campo só grava o valor no `monthSelected`, que o calendário emite na visão dos meses. O botão do ano abre a visão dos dias, e escolher um dia só muda o texto do `<input>`.
- Desde `e06ef87` (2026-11-28), que criou o campo compartilhado. Vale nas quatro telas que o usam: Transações, Categorias, Contas e Relatórios.

## Correção proposta

- O campo escuta também o `dateChange` do `<input>` e grava o primeiro dia do mês escolhido. Um dia do mês já aplicado não muda nada, como a 001 FR-023 e a 002 FR-031 pedem.
- **Alternativa descartada**: esconder o botão do ano, que é o caminho para trocar de ano mais depressa.
- **Testes**: em `month-field.spec.ts`, com o calendário de verdade: escolher um dia aplica o mês, fecha o calendário e permite limpar; um dia do mês aplicado não muda o valor.

## Correção aplicada

- **Aprovada pelo usuário em 2026-12-27**, como proposta. Falhava antes: `should apply its month, which can then be cleared`, em `month-field.spec.ts`. O par dele, `should keep the month when the day is of the month applied`, guarda o que já valia.

## Verificação

- Suíte do front (1.757 testes, eram 1.725), lint e build verdes, na entrega do R54 ao R57.
- Reprodução original no app, com o banco em memória: nas quatro telas, o `end-user` escolheu um dia, e o campo e a lista concordaram. Para ele, o calendário às vezes não fechava, também na grade dos meses, que não mudou. O navegador dele estava oculto, onde a animação de saída não roda; com ele visível, fechou em 6 de 6 tentativas, em cerca de 0,2 s.
- **Revisão final**: aprovada, com notas de documentos corrigidas.
