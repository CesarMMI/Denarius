# Gestão de transações

## Objetivo

Registrar, listar, editar e excluir transações financeiras, cada uma ligada a exatamente uma [categoria](../001-categorias/spec.md), e encontrar uma transação ou entender para onde foi o dinheiro filtrando e ordenando a lista. Entidade em [docs/dominio/transacao.md](../../dominio/transacao.md).

## Cenários

1. **Dado que** existe uma categoria, **quando** o usuário registra uma transação com data, valor e essa categoria, **então** ela aparece com esses dados.
2. **Dado que** existe uma transação, **quando** o usuário muda descrição, data, valor ou categoria, **então** ela mostra os novos dados em todos os lugares onde aparece.
3. **Dado que** existe uma transação, **quando** o usuário a exclui, **então** ela deixa de aparecer na lista.
4. **Dado** valor zero, nenhuma data, descrição com mais de 255 caracteres ou categoria inexistente, **quando** o usuário cria ou edita, **então** a solicitação é rejeitada com uma explicação clara. Uma descrição em branco é salva como "sem descrição", e não rejeitada.
5. **Dado que** várias transações foram registradas, **quando** a lista é exibida, **então** todas aparecem com data, valor, categoria e descrição, das mais recentes para as mais antigas; sem transações, a lista vem vazia.
6. **Dado** transações variadas, **quando** o usuário busca por parte da descrição, escolhe um mês, "entradas" ou "saídas" ou uma categoria, **então** só aparecem as que atendem a todos os filtros pedidos.
7. **Dado** transações variadas, **quando** o usuário ordena por data, descrição, valor, nome da categoria ou nome da conta (cenário 12), em ordem crescente ou decrescente, **então** a lista segue a ordem pedida, com o alfabeto do português do Brasil nos textos (FR-018).
8. **Dado** a transação "Farmácia São João", **quando** o usuário busca "farmacia sao", "FARMÁCIA" ou "  são joão  ", **então** ela aparece; a busca "padariá" encontra "Padaria", "acai" e "AÇAÍ" encontram "Açaí", e "farma" encontra "Farmácia" mas não "Mercado".
9. **Dado** um texto buscado com `%`, `_` ou `\`, **quando** a lista é pedida, **então** esses caracteres são procurados como texto, e não como curingas.
10. **Dado** transações com as descrições "Banana", "Água", "agua", "água" e "Agua", **quando** o usuário ordena por descrição crescente, **então** a ordem é "agua", "Agua", "água", "Água", "Banana", e a decrescente é a inversa.
11. **Dado** transações às 00:00 do dia 1 e às 23:59:59,999 do último dia de um mês, **quando** o usuário filtra esse mês, **então** as duas aparecem, e a primeira não aparece no mês anterior.
12. **Dado** transações nas contas "Nubank", "carteira" e "Água Viva", **quando** o usuário ordena por nome da conta crescente, **então** a ordem é "Água Viva", "carteira", "Nubank" (alfabeto do português do Brasil, FR-024), e a decrescente é a inversa. Só o nome é comparado: as transações de uma mesma conta, ou de contas diferentes com o mesmo nome, seguem os desempates do FR-018; por isso, com a lista filtrada por uma conta (FR-013 da [004-contas](../004-contas/spec.md)), a ordem por conta é a dos desempates nas duas direções.
13. Casos-limite: busca ou combinação sem resultado, ou com categoria inexistente, devolve lista vazia, e não erro; busca em branco equivale a "sem busca" e os espaços das pontas são ignorados; transação sem descrição nunca aparece numa busca por descrição; tipo ou campo de ordenação desconhecido, ou identificador de categoria malformado, é rejeitado com explicação, e não ignorado.

## Requisitos

- **FR-001**: O sistema DEVE permitir criar uma transação informando data, valor e categoria, com descrição opcional.
- **FR-002**: O sistema DEVE rejeitar um valor igual a zero, explicando o que está errado.
- **FR-003**: O valor DEVE poder ser positivo (dinheiro recebido) ou negativo (dinheiro gasto).
- **FR-004**: O sistema DEVE rejeitar uma transação sem data, explicando o que está errado.
- **FR-005**: O sistema DEVE rejeitar uma transação que referencie uma categoria inexistente, explicando o que está errado.
- **FR-006**: O sistema DEVE remover os espaços nas pontas da descrição e tratar uma descrição em branco ou só com espaços como ausência de descrição, em vez de rejeitá-la.
- **FR-007**: O sistema DEVE rejeitar uma descrição com mais de 255 caracteres, explicando o que está errado.
- **FR-009**: O sistema DEVE permitir ver a lista completa das transações registradas, página a página (FR-022).
- **FR-010**: O sistema DEVE permitir editar descrição, data, valor e/ou categoria a qualquer momento, com a mesma validação da criação.
- **FR-011**: O sistema DEVE permitir excluir uma transação de forma definitiva, sem restrição baseada em outros dados.
- **FR-012**: O sistema DEVE rejeitar editar ou excluir uma transação inexistente (ou já excluída), com um resultado claro de "não encontrada".
- **FR-013**: O sistema DEVE permitir buscar na lista por parte da descrição, sem diferenciar maiúsculas de minúsculas nem acentos, depois de remover os espaços das pontas do texto. Todos os caracteres do texto, inclusive `%`, `_` e `\`, valem como texto, sem curingas.
- **FR-014**: O sistema DEVE permitir restringir a lista a um único mês do calendário.
- **FR-015**: O sistema DEVE permitir restringir a lista a todas as transações, só ao dinheiro recebido (valor positivo) ou só ao gasto (valor negativo).
- **FR-016**: O sistema DEVE permitir restringir a lista a uma única categoria.
- **FR-017**: O sistema DEVE aplicar juntos todos os filtros pedidos, mostrando só as transações que atendem a todos.
- **FR-018**: O sistema DEVE permitir ordenar a lista por data, descrição, valor ou nome da categoria (e, desde 2026-12-18, nome da conta, FR-024), crescente ou decrescente, com padrão data decrescente. Os desempates (data e depois horário de criação, ambos decrescentes, exceto na ordenação por data crescente, em que também são crescentes) e a posição das transações sem descrição (início da ordem crescente, fim da decrescente) são fixos. A ordem alfabética de descrições e nomes de categoria é a de [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md). Só textos idênticos caem nos desempates.
- **FR-019**: A lista filtrada por mês, por categoria ou por ambos NÃO DEVE ter o tempo de resposta dependente da quantidade de transações de outros meses ou categorias. A busca por descrição e o filtro por tipo avaliam só as transações que passaram pelos outros filtros presentes; quando são os únicos filtros, avaliam todas, e o tempo cresce com o total. A ordenação por nome da categoria exige juntar as duas tabelas e não tem meta de tempo própria.
- **FR-021**: A validação de entrada da lista se mantém, e o texto buscado e as descrições NÃO DEVEM ser registrados em log.
- **FR-022**: A lista DEVE ser paginada e ordenada conforme [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md), com os campos, a ordem padrão e os desempates do FR-018 e do FR-024.
- **FR-023**: O formato da resposta da lista muda de uma lista de transações para o envelope da paginação. A mudança é incompatível e sai sem versionar a rota, por exceção à B2 aprovada pelo usuário em 2026-11-13; o caminho de migração é o consumidor passar a ler os itens do envelope. O contrato é republicado em `contracts/` (3.0.0).
- **FR-024** (2026-12-18): O sistema DEVE permitir ordenar a lista também pelo nome da conta, crescente ou decrescente, com a mesma ordem alfabética e os mesmos desempates da ordenação por nome da categoria (FR-018). Como ela, a ordenação por nome da conta exige juntar as tabelas e não tem meta de tempo própria (FR-019).
- **FR-025** (2026-12-18): A ordenação por nome da conta DEVE ser uma adição compatível: um valor novo entre os campos de ordenação aceitos, sem mudar os demais parâmetros, a ordem padrão, o formato da resposta nem os erros, salvo o próprio valor novo, que deixa de ser recusado. Os valores que já existiam, em qualquer forma que a API aceita, mantêm o significado. O contrato é republicado em `contracts/` (3.1.0).

## Regras de negócio e erros

- Campos, limites e o tipo pelo sinal do valor estão em [docs/dominio/transacao.md](../../dominio/transacao.md), inclusive a faixa e a escala do valor (corrigidas em [valor-sem-faixa-e-escala](../../bugs/valor-sem-faixa-e-escala/fix.md)).
- Categoria inexistente na criação ou na edição, e transação inexistente na edição ou na exclusão, respondem "não encontrada". A exclusão nunca é bloqueada: nada depende de uma transação.
- "Mês" é sempre o mês do calendário inteiro, escolhido por qualquer data dentro dele, do início do mês (inclusive) ao início do seguinte (exclusive), com o mesmo significado do recorte das categorias. Uma transação às 23:59:59,999 do último dia é do mês dele; só uma com fração de segundo além disso muda de mês em relação ao comportamento anterior.
- "Entradas" e "saídas" derivam do sinal do valor; não há tipo armazenado. A ordenação por valor usa o valor com sinal: a crescente põe a maior despesa primeiro.
- A ordenação por categoria usa o nome atual dela, então renomear uma categoria muda a posição das suas transações. O mesmo vale para a ordenação por conta.
- Ignorar acentos vale só para a busca; na ordenação eles só desempatam.

## Critérios de sucesso

- **SC-001**: O usuário registra uma transação utilizável (data, valor, categoria) em um único passo, e ela aparece imediatamente na lista.
- **SC-002**: 100% das transações trazem, diretamente, a informação de serem dinheiro recebido ou gasto.
- **SC-003**: O usuário remove de forma definitiva qualquer transação com uma única ação, sem recusa inesperada.
- **SC-004**: O usuário revisa todo o histórico percorrendo as páginas, sem consulta manual. (Até 2026-11-13: numa única solicitação.)
- **SC-005**: 100% das tentativas de registrar uma transação numa categoria inexistente, ou movê-la para uma, são rejeitadas com explicação.
- **SC-006**: O usuário vê tudo o que gastou numa categoria durante um mês, filtrando a lista por ela.
- **SC-007**: Todas as buscas dos cenários 8 e 9 encontram exatamente as transações esperadas.
- **SC-008**: Com 10.000 transações, das quais 200 no mês pedido e 200 na categoria pedida, a lista desse mês e a dessa categoria respondem, cada uma, pelo menos 5 vezes mais rápido que antes da alteração de 2026-10-11, medindo antes e depois no mesmo ambiente, com os mesmos dados e a mediana de 20 requisições. Não há teto absoluto de tempo.
- **SC-009**: Para o mesmo conjunto de transações, cada combinação de filtro e ordenação coberta pelos testes de antes da alteração devolve o mesmo conteúdo, na mesma ordem, antes e depois, exceto o que o FR-013, o limite do mês e a ordem alfabética do FR-018 alteram de propósito. Depois de 2026-11-13, a comparação é feita sobre os itens de todas as páginas (SC-001 de [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md)).
- **SC-011**: Com 10.000 transações, uma página de 10 sem filtros e na ordem padrão (data decrescente) responde em até 200 ms (mediana de 20 requisições, ambiente local de desenvolvimento). As outras ordens seguem o FR-019: a ordem por nome da categoria ou da conta não tem meta própria.
- **SC-012**: Na ordenação por nome da conta, nas duas direções e com qualquer combinação de filtros, percorrer as páginas devolve, para os mesmos dados, cada transação que atende aos filtros exatamente uma vez, na ordem do cenário 12, com o mesmo total das outras ordens.
- **SC-013**: Para o mesmo conjunto de transações, cada filtro e ordenação que já existiam devolvem o mesmo conteúdo, na mesma ordem, antes e depois da alteração de 2026-12-18 (como o SC-009).

## Fora de escopo

- Paginação do relatório "transações do mês" ([003-relatorios](../003-relatorios/spec.md)), que continua devolvendo o mês inteiro.
- Moeda (todos os valores estão numa única moeda implícita) e quem pode gerenciar as transações (uso single-tenant, como no resto da aplicação).

## Alterações anteriores

Requisitos que valeram e foram superados, mantidos como registro.

- **FR-020** (2026-10-11, superado pelo FR-022 e pelo FR-023 em 2026-11-13): levar a consulta ao banco não mudou os parâmetros aceitos, as respostas de erro, o formato da resposta nem o conjunto de transações devolvido, salvo o FR-013 e o limite do mês. A ordem alfabética do FR-018 passou a ser independente do ambiente, sem quebra de compatibilidade. O contrato foi republicado como 1.3.0, aditivo.
- **FR-021**, até 2026-11-13: nenhum parâmetro novo era aceito na lista; o FR-022 acrescentou a página e o tamanho.
- **SC-010** (2026-10-11, superado pelo FR-023 em 2026-11-13): nenhum consumidor da API precisava mudar, porque requisições e respostas da lista mantinham o formato.
