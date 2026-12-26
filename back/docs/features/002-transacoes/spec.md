# Gestão de transações

## Objetivo

Registrar, listar, editar e excluir transações financeiras (uma a uma ou várias de uma vez), cada uma ligada a exatamente uma [categoria](../001-categorias/spec.md), e encontrar uma transação ou entender para onde foi o dinheiro filtrando e ordenando a lista. Entidade em [docs/dominio/transacao.md](../../dominio/transacao.md).

## Cenários

1. **Dado que** existe uma categoria, **quando** o usuário registra uma transação com descrição, data, valor e essa categoria, **então** ela aparece com esses dados.
2. **Dado que** existe uma transação, **quando** o usuário muda descrição, data, valor ou categoria, **então** ela mostra os novos dados em todos os lugares onde aparece.
3. **Dado que** existe uma transação, **quando** o usuário a exclui, **então** ela deixa de aparecer na lista.
4. **Dado** valor zero, nenhuma data, nenhuma descrição (ausente, vazia ou só com espaços), descrição com mais de 255 caracteres ou categoria inexistente, **quando** o usuário cria ou edita, **então** a solicitação é rejeitada com uma explicação clara, e nada é gravado.
5. **Dado que** várias transações foram registradas, **quando** a lista é exibida, **então** todas aparecem com data, valor, categoria e descrição, das mais recentes para as mais antigas; sem transações, a lista vem vazia.
6. **Dado** transações variadas, **quando** o usuário busca por parte da descrição, escolhe um mês, "entradas" ou "saídas" ou uma categoria, **então** só aparecem as que atendem a todos os filtros pedidos.
7. **Dado** transações variadas, **quando** o usuário ordena por data, descrição, valor, nome da categoria ou nome da conta (cenário 12), em ordem crescente ou decrescente, **então** a lista segue a ordem pedida, com o alfabeto do português do Brasil nos textos (FR-018).
8. **Dado** a transação "Farmácia São João", **quando** o usuário busca "farmacia sao", "FARMÁCIA" ou "  são joão  ", **então** ela aparece; a busca "padariá" encontra "Padaria", "acai" e "AÇAÍ" encontram "Açaí", e "farma" encontra "Farmácia" mas não "Mercado".
9. **Dado** um texto buscado com `%`, `_` ou `\`, **quando** a lista é pedida, **então** esses caracteres são procurados como texto, e não como curingas.
10. **Dado** transações com as descrições "Banana", "Água", "agua", "água" e "Agua", **quando** o usuário ordena por descrição crescente, **então** a ordem é "agua", "Agua", "água", "Água", "Banana", e a decrescente é a inversa.
11. **Dado** transações no primeiro e no último dia de um mês, **quando** o usuário filtra esse mês, **então** as duas aparecem, e nenhuma aparece no mês anterior nem no seguinte.
12. **Dado** transações nas contas "Nubank", "carteira" e "Água Viva", **quando** o usuário ordena por nome da conta crescente, **então** a ordem é "Água Viva", "carteira", "Nubank" (alfabeto do português do Brasil, FR-024), e a decrescente é a inversa. Só o nome é comparado: as transações de uma mesma conta, ou de contas diferentes com o mesmo nome, seguem os desempates do FR-018; por isso, com a lista filtrada por uma conta (FR-013 da [004-contas](../004-contas/spec.md)), a ordem por conta é a dos desempates nas duas direções.
13. Casos-limite: busca ou combinação sem resultado, ou com categoria inexistente, devolve lista vazia, e não erro; busca em branco equivale a "sem busca" e os espaços das pontas são ignorados; tipo ou campo de ordenação desconhecido, ou identificador de categoria malformado, é rejeitado com explicação, e não ignorado.
14. **Dado** várias transações, **quando** o usuário exclui de uma vez algumas delas, escolhidas pelos identificadores, **então** todas as escolhidas deixam de aparecer na lista, as demais continuam, e ele fica sabendo quantas foram excluídas.
15. **Dado que** uma das transações escolhidas já foi excluída (em outra aba, por exemplo) ou nunca existiu, **quando** o usuário exclui o grupo, **então** as que existem são excluídas, a ausente (ou um identificador de categoria, conta ou layout) é ignorada sem erro, e a quantidade informada conta só as excluídas de fato; o mesmo identificador repetido conta uma vez.
16. **Dado** um pedido de exclusão em massa sem nenhuma transação, com mais de 2.000 identificadores (contando os repetidos), com a lista de identificadores ausente ou vazia, com um elemento nulo, vazio (só zeros) ou malformado, ou com o corpo acima do limite dos lotes, **quando** ele é enviado, **então** é rejeitado com explicação e nada é excluído; com vários identificadores inválidos, a explicação aponta cada um pela posição.
17. **Dado que** nenhuma das transações escolhidas existe mais (o pedido foi repetido depois de uma resposta perdida, ou o grupo já foi excluído em outra aba), **quando** o usuário exclui o grupo, **então** a operação dá certo e informa zero excluídas.
18. **Dado que** um grupo de transações registrado por uma importação foi excluído em massa, **quando** o usuário vê a lista, os saldos e os relatórios ou verifica de novo as possíveis duplicadas do mesmo arquivo, **então** tudo fica como se cada transação tivesse sido excluída uma a uma: elas não aparecem nem contam como possíveis duplicadas.
19. **Dado** uma transação registrada sem descrição (ausente ou só com espaços) antes da alteração de 2026-12-25, na categoria "Mercado", **quando** a alteração é aplicada, **então** a descrição dela passa a ser "Mercado", e a data, o valor, a categoria, a conta e os horários de criação e de edição continuam os mesmos. Renomear a categoria depois não muda essa descrição, e a transação passa a ser encontrada e ordenada por ela, como qualquer outra. A descrição de uma transação que já a tinha não muda.
20. **Dado** as datas `2026-11-30`, `2026-11-30T10:00:00`, `2026-11-30T23:59:59Z` e `2026-11-30T23:00:00-03:00`, **quando** uma transação é criada ou editada com cada uma, **então** a data dela é o dia 30/11/2026, e a resposta e a lista a devolvem como `2026-11-30`, sem hora nem fuso. O mesmo vale para os extremos aceitos, `0001-01-02` e `9999-12-31`, que são guardados, devolvidos, filtrados e somados como qualquer outro dia.
21. **Dado** duas transações do mesmo dia, a primeira registrada com a hora 18:00 e a segunda, depois, com a hora 09:00, **quando** a lista é ordenada por data decrescente, **então** a segunda vem primeiro: a hora enviada não conta, e o desempate é o da criação (FR-018). O mesmo vale para as transações gravadas com hora antes da alteração, cuja ordem dentro do dia pode mudar.
22. **Dado** uma transação gravada antes da alteração com uma hora, **quando** a alteração é aplicada, **então** ela fica no mesmo dia que a API devolvia, qualquer que seja o fuso do servidor ou do banco.
23. **Dado que** a alteração dos dados gravados falha no meio, **então** nenhuma transação muda, e ela pode ser aplicada de novo.
24. **Dado** a descrição ausente, nula, vazia ou só com espaços, **quando** a transação é criada ou editada, **então** as quatro formas recebem a mesma explicação, a da regra da descrição.

## Requisitos

- **FR-001**: O sistema DEVE permitir criar uma transação informando descrição, data, valor e categoria, todos obrigatórios (a descrição, desde 2026-12-25).
- **FR-002**: O sistema DEVE rejeitar um valor igual a zero, explicando o que está errado.
- **FR-003**: O valor DEVE poder ser positivo (dinheiro recebido) ou negativo (dinheiro gasto).
- **FR-004**: O sistema DEVE rejeitar uma transação sem data, explicando o que está errado.
- **FR-005**: O sistema DEVE rejeitar uma transação que referencie uma categoria inexistente, explicando o que está errado.
- **FR-006** (alterado em 2026-12-25): O sistema DEVE remover os espaços nas pontas da descrição e rejeitar uma descrição ausente, nula, vazia ou só com espaços, sempre com a mesma explicação. Conta como espaço qualquer espaço em branco Unicode, inclusive o não separável, a tabulação e a quebra de linha.
- **FR-007**: O sistema DEVE rejeitar uma descrição com mais de 255 caracteres, explicando o que está errado.
- **FR-009**: O sistema DEVE permitir ver a lista completa das transações registradas, página a página (FR-022).
- **FR-010**: O sistema DEVE permitir editar descrição, data, valor e/ou categoria a qualquer momento, com a mesma validação da criação.
- **FR-011**: O sistema DEVE permitir excluir uma transação de forma definitiva, sem restrição baseada em outros dados.
- **FR-012**: O sistema DEVE rejeitar editar ou excluir uma transação inexistente (ou já excluída), com um resultado claro de "não encontrada".
- **FR-013**: O sistema DEVE permitir buscar na lista por parte da descrição, sem diferenciar maiúsculas de minúsculas nem acentos, depois de remover os espaços das pontas do texto. Todos os caracteres do texto, inclusive `%`, `_` e `\`, valem como texto, sem curingas; só o caractere nulo (U+0000) é recusado, com o motivo (alterado em 2026-12-26).
- **FR-014**: O sistema DEVE permitir restringir a lista a um único mês do calendário.
- **FR-015**: O sistema DEVE permitir restringir a lista a todas as transações, só ao dinheiro recebido (valor positivo) ou só ao gasto (valor negativo).
- **FR-016**: O sistema DEVE permitir restringir a lista a uma única categoria.
- **FR-017**: O sistema DEVE aplicar juntos todos os filtros pedidos, mostrando só as transações que atendem a todos.
- **FR-018**: O sistema DEVE permitir ordenar a lista por data, descrição, valor ou nome da categoria (e, desde 2026-12-18, nome da conta, FR-024), crescente ou decrescente, com padrão data decrescente. Os desempates (data e depois horário de criação, ambos decrescentes, exceto na ordenação por data crescente, em que também são crescentes) são fixos. A ordem alfabética de descrições e nomes de categoria é a de [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md). Só textos idênticos caem nos desempates.
- **FR-019**: A lista filtrada por mês, por categoria ou por ambos NÃO DEVE ter o tempo de resposta dependente da quantidade de transações de outros meses ou categorias. A busca por descrição e o filtro por tipo avaliam só as transações que passaram pelos outros filtros presentes; quando são os únicos filtros, avaliam todas, e o tempo cresce com o total. A ordenação por nome da categoria exige juntar as duas tabelas e não tem meta de tempo própria.
- **FR-021**: A validação de entrada da lista se mantém, e o texto buscado e as descrições NÃO DEVEM ser registrados em log.
- **FR-022**: A lista DEVE ser paginada e ordenada conforme [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md), com os campos, a ordem padrão e os desempates do FR-018 e do FR-024.
- **FR-023**: O formato da resposta da lista muda de uma lista de transações para o envelope da paginação. A mudança é incompatível e sai sem versionar a rota, por exceção à B2 aprovada pelo usuário em 2026-11-13; o caminho de migração é o consumidor passar a ler os itens do envelope. O contrato é republicado em `contracts/` (3.0.0).
- **FR-024** (2026-12-18): O sistema DEVE permitir ordenar a lista também pelo nome da conta, crescente ou decrescente, com a mesma ordem alfabética e os mesmos desempates da ordenação por nome da categoria (FR-018). Como ela, a ordenação por nome da conta exige juntar as tabelas e não tem meta de tempo própria (FR-019).
- **FR-025** (2026-12-18): A ordenação por nome da conta DEVE ser uma adição compatível: um valor novo entre os campos de ordenação aceitos, sem mudar os demais parâmetros, a ordem padrão, o formato da resposta nem os erros, salvo o próprio valor novo, que deixa de ser recusado. Os valores que já existiam, em qualquer forma que a API aceita, mantêm o significado. O contrato é republicado em `contracts/` (3.1.0).
- **FR-026** (2026-12-20): O sistema DEVE permitir excluir de forma definitiva, numa única operação, de 1 a 2.000 transações escolhidas pelos identificadores, sem restrição baseada em outros dados (como o FR-011).
- **FR-027** (2026-12-20): A exclusão em massa DEVE ser tudo ou nada: ou todas as transações existentes entre as escolhidas são excluídas, ou, numa falha, nenhuma é.
- **FR-028** (2026-12-20): Na exclusão em massa, um identificador que não corresponde a nenhuma transação DEVE ser ignorado, sem erro e sem impedir a exclusão das demais (diferente do FR-012, que vale para a exclusão de uma transação), e um identificador repetido DEVE contar uma vez. A resposta DEVE informar quantas transações foram excluídas de fato, inclusive zero, que é sucesso. Repetir o mesmo pedido é seguro. Com exclusões simultâneas de transações em comum, cada transação conta em uma só resposta.
- **FR-029** (2026-12-20): O sistema DEVE rejeitar, explicando o que está errado e sem excluir nada, um pedido de exclusão em massa sem identificadores, com mais de 2.000 identificadores enviados (os repetidos contam, como os itens do registro em lote), com um identificador vazio (só zeros) ou ausente, com um que não seja um identificador válido, ou acima do tamanho máximo de corpo dos lotes. Os identificadores inválidos são apontados todos, pela posição na lista (a partir de 0), no formato de erro do registro em lote; a chave e as mensagens exatas ficam no contrato.
- **FR-030** (2026-12-20): A exclusão em massa DEVE ser uma adição compatível: uma operação nova, sem mudar as rotas, os formatos, os status nem os erros das que já existem. O contrato é republicado em `contracts/` (3.3.0).
- **FR-031** (2026-12-20): Os identificadores pedidos e os dados das transações excluídas NÃO DEVEM ser registrados em log.
- **FR-032** (2026-12-25): Toda transação DEVE ter descrição, inclusive as registradas antes desta alteração: as que não tinham DEVEM receber o nome que a categoria delas tem no momento da alteração, sem mudar nenhum outro dado, inclusive o horário da última edição. A alteração dos dados gravados DEVE ser tudo ou nada.
- **FR-033** (2026-12-25): A data de uma transação DEVE ser só o dia do calendário, sem hora nem fuso, no que é guardado e no que é devolvido (`AAAA-MM-DD`). As transações já registradas DEVEM manter o dia que a API devolvia, independentemente do fuso do servidor ou do banco, e os horários de criação e de edição.
- **FR-034** (2026-12-25): Na criação e na edição, o sistema DEVE continuar aceitando a data em todas as formas que aceitava, com ou sem hora e fuso, e guardar só o dia como escrito. O formato descrito no contrato para a entrada não muda, e o dia devolvido numa resposta DEVE ser aceito de volta. Uma data que era recusada continua sendo, com a mesma resposta quando é o único erro. A exceção é o dia 01/01/0001 com hora, que era aceito e passa a contar como data ausente.
- **FR-035** (2026-12-25): A alteração DEVE poder ser desfeita sem perder nenhuma transação nem mudar o dia, o valor, a categoria ou a conta delas. O que não volta são as descrições preenchidas pelo FR-032, que não se distinguem das digitadas, e a hora das transações antigas, que passa a ser a meia-noite em UTC, em qualquer fuso do servidor ou do banco.
- **FR-036** (2026-12-25): A descrição obrigatória, o formato da data nas respostas e a recusa do dia 01/01/0001 com hora (FR-034) são mudanças incompatíveis e saem sem versionar as rotas, por exceção à B2 aprovada pelo usuário em 2026-12-25. O caminho de migração é o consumidor passar a enviar sempre uma descrição e a ler a data como um dia (`AAAA-MM-DD`). As demais partes das rotas de transações NÃO DEVEM mudar. O contrato é republicado em `contracts/` (5.0.0).

## Regras de negócio e erros

- Campos, limites e o tipo pelo sinal do valor estão em [docs/dominio/transacao.md](../../dominio/transacao.md), inclusive a faixa e a escala do valor (corrigidas em [valor-sem-faixa-e-escala](../../bugs/valor-sem-faixa-e-escala/fix.md)).
- Categoria inexistente na criação ou na edição, e transação inexistente na edição ou na exclusão, respondem "não encontrada". Sem categoria ou sem descrição, a criação e a edição são rejeitadas como dado inválido (a categoria, corrigida em [categoria-vazia-responde-404](../../bugs/categoria-vazia-responde-404.md)). A exclusão nunca é bloqueada: nada depende de uma transação.
- Com mais de um erro na mesma solicitação, a resposta traz um deles, e qual deles não é garantido.
- A exclusão em massa tem os mesmos efeitos de excluir cada transação, uma a uma: saldos, relatórios, lista e verificação de possíveis duplicadas deixam de contar as excluídas. Um identificador de outra coisa (categoria, conta, layout) é só um identificador sem transação: é ignorado e nunca exclui nada fora das transações.
- "Mês" é sempre o mês do calendário inteiro, escolhido por qualquer data dentro dele, do primeiro ao último dia, os dois incluídos, com o mesmo significado do recorte das categorias. Como a data é só um dia, uma transação do último dia é sempre do mês dele.
- "Entradas" e "saídas" derivam do sinal do valor; não há tipo armazenado. A ordenação por valor usa o valor com sinal: a crescente põe a maior despesa primeiro.
- A ordenação por categoria usa o nome atual dela, então renomear uma categoria muda a posição das suas transações. O mesmo vale para a ordenação por conta.
- Ignorar acentos vale só para a busca; na ordenação eles só desempatam.

## Critérios de sucesso

- **SC-001**: O usuário registra uma transação utilizável (descrição, data, valor, categoria) em um único passo, e ela aparece imediatamente na lista.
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
- **SC-014**: O usuário exclui até 2.000 transações com uma única ação, em vez de uma ação por transação.
- **SC-015**: Com 10.000 transações, excluir 2.000 delas numa só operação responde em até 1 s (mediana de 5 execuções, ambiente local de desenvolvimento). A meta vale para qualquer pedido aceito, inclusive 2.000 identificadores inexistentes ou repetidos.
- **SC-016**: Todos os pedidos do cenário 16 são rejeitados sem que nenhuma transação seja excluída, e em todos os dos cenários 15 e 17 a quantidade informada é igual à de transações que deixaram de existir.
- **SC-018**: Depois de uma exclusão em massa, lista, saldos, relatórios e verificação de duplicadas dão o mesmo resultado que depois de excluir as mesmas transações uma a uma (cenário 18); com dois pedidos simultâneos de transações em comum, a soma das quantidades informadas é igual ao número de transações que deixaram de existir.
- **SC-017**: Para as mesmas requisições, as rotas que já existiam (inclusive `DELETE` de uma transação, o registro em lote e a verificação de duplicadas) dão a mesma resposta antes e depois da alteração de 2026-12-20.
- **SC-019**: Depois da alteração de 2026-12-25, 100% das transações têm descrição, e a quantidade de transações, os saldos das contas, a quantidade e o saldo das categorias, os totais dos relatórios e o dia de cada transação são iguais aos de antes, com o servidor e o banco em UTC e em America/Sao_Paulo.
- **SC-020**: 100% das tentativas de criar ou editar uma transação sem descrição são rejeitadas com explicação, e 100% das datas do cenário 20 resultam no mesmo dia.
- **SC-021**: Aplicar e desfazer a alteração mantém 100% das transações, com o mesmo dia, valor, categoria e conta, com o banco em UTC e em America/Sao_Paulo; uma falha no meio não muda nenhuma.
- **SC-022**: As metas de tempo do SC-011 e do SC-015 continuam valendo, e a lista de um mês e a de uma categoria, com os dados do SC-008, não ficam mais de 10% mais lentas que antes da alteração de 2026-12-25 (mediana de 20 requisições, no mesmo ambiente). As listas de categorias e de contas, que somam por data, continuam dentro das metas de tempo delas (SC-006 da [001-categorias](../001-categorias/spec.md), SC-005 e SC-007 da [004-contas](../004-contas/spec.md)).

## Fora de escopo

- Na alteração de 2026-12-25: recusar datas com hora ou fuso na entrada, mudar os parâmetros de mês das listas, sugerir uma descrição ao registrar uma transação e fazer funcionar os relatórios que pedem um mês anterior a janeiro do ano 1, que não existe (já falham hoje).
- Na exclusão em massa (2026-12-20): excluir pelo filtro da lista em vez de por identificadores, desfazer uma exclusão, e excluir em massa categorias, contas ou layouts de importação.
- Paginação do relatório "transações do mês" ([003-relatorios](../003-relatorios/spec.md)), que continua devolvendo o mês inteiro.
- Moeda (todos os valores estão numa única moeda implícita) e quem pode gerenciar as transações (uso single-tenant, como no resto da aplicação).

## Alterações anteriores

Requisitos que valeram e foram superados, mantidos como registro.

- **FR-001 e FR-006**, até 2026-12-25: a descrição era opcional, e uma em branco era salva como "sem descrição". No **FR-018**, as transações sem descrição vinham no início da ordem crescente e no fim da decrescente e, no cenário 13, nunca apareciam numa busca por descrição.
- **Data com hora**, até 2026-12-25: a hora enviada era guardada, devolvida (em UTC) e contava na ordenação por data.
- **FR-020** (2026-10-11, superado pelo FR-022 e pelo FR-023 em 2026-11-13): levar a consulta ao banco não mudou os parâmetros aceitos, as respostas de erro, o formato da resposta nem o conjunto de transações devolvido, salvo o FR-013 e o limite do mês. A ordem alfabética do FR-018 passou a ser independente do ambiente, sem quebra de compatibilidade. O contrato foi republicado como 1.3.0, aditivo.
- **FR-021**, até 2026-11-13: nenhum parâmetro novo era aceito na lista; o FR-022 acrescentou a página e o tamanho.
- **SC-010** (2026-10-11, superado pelo FR-023 em 2026-11-13): nenhum consumidor da API precisava mudar, porque requisições e respostas da lista mantinham o formato.
