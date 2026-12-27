# salvar-fora-do-filtro

Item R57 do `ROADMAP.md`.

## Sintoma

- **Esperado**: quando a transação salva não atende aos filtros em uso, a mensagem avisa que ela não aparece na lista, sem mudar os filtros (002 FR-017, SC-002 e cenário 13).
- **Observado**: a mensagem é só "Transação criada.", e a transação não está na lista. Reprodução: filtrar por "salario" e criar "Pastel".

## Causa raiz

- `transactions-page.ts:342`: o `save()` mostra sempre a mesma mensagem, desde `762f3ad` (2026-10-03).

## Correção proposta

- **Texto**, o do exemplo do cenário 13: "Transação criada, mas ela não aparece com os filtros em uso." e "Transação salva, mas ela não aparece com os filtros em uso.", por 5 segundos em vez de 3, por serem mais longos. Quem atende aos filtros continua com a mensagem de hoje.
- **Como saber**: a página compara a transação enviada com os filtros, numa função ao lado do tipo deles. A descrição é procurada sem diferenciar maiúsculas nem acentos, como na API.
- **Alternativa descartada**: procurar a transação na lista recarregada. A lista vem em partes, e uma transação que atende aos filtros pode estar numa parte ainda não carregada.
- **Limite**: a regra da busca passa a existir também no front. Em letras raras, como o "ß", e no travessão e nas aspas curvas, que a API trata como "-" e aspas retas, as duas podem divergir, e o efeito é só a mensagem.
- **Fora da correção**: "Transação restaurada.", do "Desfazer", porque o FR-017 só fala de salvar.
- **Testes**: em `transactions-page.spec.ts`, um caso por filtro (descrição, tipo, categoria, conta e mês) e um que atende a todos, com maiúsculas e sem acento.

## Correção aplicada

- **Aprovada pelo usuário em 2026-12-27**, como proposta. A função é a `meetsFilters`, num arquivo ao lado da página, e não do tipo, porque nenhuma pasta `types/` tem funções. Falhavam antes, em `transactions-page.spec.ts`: os cinco casos de `should say it is not in the list when the %s of the filters leaves it out` e `should say it is not in the list anymore when the edited transaction no longer meets the filters`. `meets-filters.spec.ts` cobre a comparação, com 18 casos.

## Verificação

- Suíte do front (1.757 testes, eram 1.725), lint e build verdes, na entrega do R54 ao R57.
- Reprodução original no app: o aviso apareceu ao criar e ao editar, com os filtros de descrição, mês, tipo, categoria e conta. Com "pao" no filtro, "Pão doce" teve a mensagem normal.
- **Revisão final**: aprovada. Corrigido um achado médio: "ª" e "º" valem como "a" e "o", como na API.
