# link-da-quantidade-sem-o-mes

Item R56 do `ROADMAP.md`.

## Sintoma

- **Esperado**: em Categorias, a quantidade é um link para as transações da categoria no mesmo período, com `&month=YYYY-MM` quando há um mês escolhido (001 FR-004; 002 FR-028).
- **Observado**: com 03/2026 escolhido, "Mercado" mostra 4 transações, e o link abre as 37 de todos os meses. Reprodução: escolher um mês em Categorias e clicar numa quantidade.

## Causa raiz

- `categories-table.html:52`: o link leva só a categoria, desde `762f3ad` (2026-10-03), e a tabela não recebe o mês da página. O link do "Movimento do mês", em Contas, leva.
- O teste `should link the count to the transactions of the category` só confere o link sem mês.

## Correção proposta

- A tabela de categorias recebe o mês do filtro, como a de contas, e o link o leva. Sem mês escolhido, o endereço continua como hoje.
- **Teste**: em `categories-table.spec.ts`, o endereço com e sem mês.

## Correção aplicada

- **Aprovada pelo usuário em 2026-12-27**, como proposta. O mês é uma entrada obrigatória da tabela, para o compilador cobrar quem a usa. Falhavam antes: `should link the count to the transactions of the category in the month chosen`, em `categories-table.spec.ts`, e `should link the counts to the transactions of the month chosen (FR-004)`, em `categories-page.spec.ts`.

## Verificação

- Suíte do front (1.757 testes, eram 1.725), lint e build verdes, na entrega do R54 ao R57.
- Reprodução original no app: com 03/2026, o "2" de Mercado abriu 2 transações, já com a categoria e o mês nos filtros; sem mês, abriu as 4.
- **Revisão final**: aprovada, com notas de documentos corrigidas.
