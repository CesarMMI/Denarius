# Gestão de categorias

Spec retroativa, derivada da implementação e dos testes.

## Objetivo

Criar, listar, editar e excluir categorias (nome e cor) e ver, em cada uma, quantas transações tem e quanto elas somam, com busca, filtro de uso e ordenação. Assim o usuário organiza as transações do seu jeito e vê para onde vai o dinheiro sem somar à mão.

## Cenários

1. **Dado** nenhuma categoria, **quando** o usuário cria uma com nome e cor, **então** ela aparece com esse nome e essa cor.
2. **Dado** uma categoria, **quando** o usuário a renomeia ou muda a cor, **então** ela mostra o novo nome e a nova cor em todos os lugares onde aparece.
3. **Dado** uma categoria sem transações, **quando** o usuário a exclui, **então** ela sai da lista.
4. **Dado** uma categoria com transações, **quando** o usuário tenta excluí-la sem escolher o que fazer com elas, **então** a exclusão é recusada com o motivo, e nada muda.
5. **Dado** um nome em branco, longo demais ou uma cor inválida, **quando** o usuário cria ou edita, **então** a solicitação é rejeitada com explicação clara.
6. **Dado** uma categoria com três transações, **quando** a lista é exibida, **então** ela mostra quantidade três e o saldo somado; sem transações, mostra zero e zero.
7. **Dado** um mês pedido, **quando** a lista é exibida, **então** só as transações com data nesse mês entram nos totais.
8. **Dado** várias categorias, **quando** o usuário busca por parte do nome, filtra por "em uso" ou "sem uso" ou ordena, **então** a lista reflete a escolha.
9. **Dado** categorias com os nomes "Banana", "Água", "agua", "água" e "Agua", **quando** o usuário ordena por nome crescente, **então** a ordem é "agua", "Agua", "água", "Água", "Banana", e a decrescente é a inversa (regra de [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md), verificada aqui porque a ordem das categorias mudou).
10. **Dado** uma categoria com transações, **quando** o consumidor a encontra em qualquer página da lista, com ou sem mês, **então** ela mostra a mesma quantidade, o mesmo saldo e a mesma possibilidade de exclusão que na lista completa.
11. **Dado** uma categoria, com ou sem transações, **quando** o consumidor a cria, renomeia ou muda a cor, **então** a resposta traz o identificador, as datas de criação e de última alteração, o nome e a cor, e nada sobre as transações. A quantidade, o saldo e a possibilidade de exclusão continuam na lista, com os valores certos.
12. Casos-limite: busca ou filtro sem resultado devolve lista vazia, e não erro; transação no primeiro ou no último dia do mês entra nos totais desse mês; espaços nas pontas do nome são removidos.
13. **Dado** a categoria "Lanches" com três transações (uma de um mês passado, uma de hoje e uma futura) e a categoria "Mercado" com duas, **quando** o usuário exclui "Lanches" escolhendo excluir as transações, **então** a categoria e as três saem das listas, dos totais, dos relatórios (inclusive os de meses passados), dos saldos das contas e da verificação de possíveis duplicadas, e "Mercado" continua como estava.
14. **Dado** as mesmas categorias, **quando** o usuário exclui "Lanches" escolhendo mover as transações para "Mercado", **então** "Lanches" sai da lista, e "Mercado" fica com as cinco, com a quantidade e o saldo somados, em cada mês e no total. O total de transações, os saldos das contas e os totais de receitas e despesas não mudam. Os relatórios ficam, também nos meses passados, como se as cinco sempre tivessem sido de "Mercado".
15. **Dado** uma categoria sem transações, **quando** o usuário a exclui com qualquer das duas escolhas, **então** ela é excluída como sem escolha.
16. **Dado** um pedido de exclusão com as duas escolhas juntas, com uma escolha repetida ou que não dá para ler, ou com um destino que é a própria categoria, vazio (sem valor ou só zeros), malformado ou inexistente, **quando** ele é enviado, **então** é recusado com o motivo, e nada muda, tenha a categoria transações ou não.
17. **Dado** que a exclusão falha depois de excluir ou mover as transações, **então** a categoria e todas as transações continuam como antes, e o pedido pode ser repetido.
18. **Dado** uma categoria já excluída com uma das escolhas, **quando** o mesmo pedido é repetido, **então** a resposta é "não encontrada", e as transações movidas continuam na categoria de destino.
19. **Dado** um layout de importação com "Lanches" como categoria padrão, **quando** ela é excluída com qualquer das escolhas, **então** o layout continua existindo, sem categoria padrão.

## Requisitos

- **FR-001**: O sistema DEVE permitir criar uma categoria informando nome e cor.
- **FR-002**: O sistema DEVE rejeitar nome vazio, só com espaços ou com mais de 100 caracteres, explicando o erro.
- **FR-003**: O sistema DEVE remover os espaços no início e no fim do nome.
- **FR-004**: O sistema DEVE rejeitar uma cor que não seja um código de cor válido, explicando o erro.
- **FR-006**: O sistema DEVE permitir ver a lista completa de categorias, página a página (FR-016).
- **FR-007**: O sistema DEVE permitir renomear e/ou mudar a cor a qualquer momento, com a mesma validação da criação.
- **FR-008**: O sistema DEVE permitir excluir uma categoria sem transações.
- **FR-009** (alterado em 2026-12-25): O sistema DEVE recusar a exclusão de uma categoria com uma ou mais transações, de qualquer data, explicando o motivo, quando o pedido não traz a escolha do FR-021. A possibilidade de exclusão informada na lista continua com o mesmo valor: diz se a categoria pode ser excluída sem escolha, ou seja, se não tem transações de nenhuma data.
- **FR-010**: O sistema DEVE rejeitar, com resultado claro de "não encontrada", editar ou excluir uma categoria inexistente.
- **FR-011**: Para cada categoria da lista, o sistema DEVE informar a quantidade de transações e o saldo (soma dos valores).
- **FR-012**: O sistema DEVE permitir restringir quantidade e saldo a um único mês do calendário.
- **FR-013**: O sistema DEVE permitir filtrar só as categorias com pelo menos uma transação, ou só as sem nenhuma.
- **FR-014**: O sistema DEVE permitir buscar por parte do nome, sem diferenciar maiúsculas nem acentos.
- **FR-015**: O sistema DEVE permitir ordenar por nome, quantidade de transações ou saldo, crescente ou decrescente, com padrão nome crescente. A partir de 2026-11-13, a ordem por nome é a alfabética de [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md), e os empates do campo pedido caem no nome e depois na data de criação, ambos crescentes.
- **FR-016**: A lista DEVE ser paginada e ordenada conforme [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md), com os campos, a ordem padrão e os desempates do FR-015.
- **FR-017**: A quantidade, o saldo, os filtros, a ordenação e a paginação DEVEM acontecer na fonte dos dados, sem carregar as transações nem todas as categorias para calcular uma página.
- **FR-018**: O formato da resposta da lista muda de uma lista de categorias para o envelope da paginação. A mudança é incompatível e sai sem versionar a rota, por exceção à B2 aprovada pelo usuário em 2026-11-13; o caminho de migração é o consumidor passar a ler os itens do envelope. O contrato é republicado em `contracts/` (2.0.0).
- **FR-019**: A resposta da criação e da edição DEVE trazer só o que é da própria categoria: identificador, datas de criação e de última alteração, nome e cor. A quantidade de transações, o saldo e a possibilidade de exclusão NÃO DEVEM aparecer nela, nem zerados, e a descrição da API gerada (OpenAPI) não os anuncia ali. Só a lista os informa (FR-011), e os itens dela não mudam.
- **FR-020**: O FR-019 tira campos de uma resposta. A mudança é incompatível e sai sem versionar a rota, por exceção à B2 aprovada pelo usuário em 2026-12-25; o caminho de migração é o consumidor ler esses valores na lista, como já precisava fazer para ter os valores certos depois de uma edição. O contrato é republicado em `contracts/` (3.0.0).
- **FR-021** (2026-12-25): Ao excluir uma categoria com transações, o usuário DEVE poder escolher entre **excluir** todas as transações dela junto, de forma definitiva, ou **movê-las** todas para outra categoria existente. A escolha vale para todas as transações dela, de qualquer data, inclusive as futuras, e sem limite de quantidade.
- **FR-022** (2026-12-25): A escolha DEVE ser explícita. Sem ela, vale a recusa do FR-009, com a mesma resposta de antes, e o sistema NÃO DEVE supor nenhuma das duas. As duas juntas DEVEM ser recusadas, e também uma escolha inválida ou repetida (dois destinos, por exemplo, mesmo que iguais), ainda que a categoria não tenha transações: um pedido errado não vale como pedido sem escolha. Dizer explicitamente que não quer excluir as transações é o mesmo que não escolher essa opção.
- **FR-023** (2026-12-25): A categoria de destino DEVE existir e ser diferente da excluída. Um destino inválido, inclusive um que não existe, DEVE ser recusado como dado inválido (400), e não como "não encontrada" (404): na exclusão, o 404 diz só que a categoria a excluir não existe, e quem o lê como "já foi excluída" não pode se enganar por causa do destino.
- **FR-024** (2026-12-25): A exclusão com escolha DEVE ser tudo ou nada: ou a categoria sai e todas as transações dela têm o destino escolhido, ou, numa recusa ou falha, nada muda. Com outras operações ao mesmo tempo nela, no destino ou nas transações dela, o resultado DEVE ser o de uma depois da outra, em alguma ordem: de dois pedidos de exclusão dela, só um vale, por inteiro, e o outro recebe "não encontrada"; se o destino sai antes, a exclusão é recusada; e uma transação criada, editada ou excluída nesse momento nunca fica sem categoria. A operação que perde a disputa não muda nada.
- **FR-025** (2026-12-25): Mover DEVE manter o identificador, a descrição, a data, o valor, a conta e o horário de criação de cada transação, e mudar só a categoria e o horário da última edição, como na edição de cada uma. As transações que já eram da categoria de destino e o horário da última alteração dela NÃO DEVEM mudar.
- **FR-026** (2026-12-25): Excluída a categoria, os layouts de importação que a têm como padrão DEVEM continuar existindo, sem categoria padrão, também quando as transações são movidas: o layout não passa a apontar para a categoria de destino. O horário da última alteração deles não muda, como já é hoje.
- **FR-027** (2026-12-25): A escolha DEVE ser uma adição compatível: um pedido de exclusão sem ela recebe as mesmas respostas de antes, e nenhuma outra rota muda. O contrato é republicado em `contracts/` (3.1.0).
- **FR-028** (2026-12-25): Os identificadores e os dados das transações excluídas ou movidas NÃO DEVEM ser registrados em log.

## Regras de negócio e erros

- Entrada inválida (nome, cor), exclusão de categoria em uso sem escolha, escolha inválida (as duas juntas, repetida, ilegível, ou com destino vazio, malformado, inexistente ou igual à categoria excluída): 400. Categoria inexistente: 404. As regras permanentes estão em [categoria](../../dominio/categoria.md) e os erros em [api.md](../../api.md).
- Nomes não precisam ser únicos. A cor é qualquer hexadecimal válido, sem paleta fixa.
- Um "mês" é o mês do calendário inteiro, e não uma janela de 30 dias.
- Excluir e mover são definitivos: não há como desfazer, e, depois de mover, nada indica de que categoria a transação veio. A escolha vale para as transações que existirem na hora da exclusão, mesmo que o usuário tenha visto uma quantidade menor.
- A última categoria também pode ser excluída. Sem outra, só resta excluir as transações junto ou criar antes a categoria de destino.
- Com mais de um erro no mesmo pedido, a resposta traz um deles, e qual deles não é garantido.
- Se o consumidor desiste do pedido ou perde a resposta, a exclusão pode ter sido concluída. A lista de categorias e a de transações dizem o que aconteceu.
- A exclusão com sucesso responde como antes, sem corpo. A quantidade de transações que ela afeta já está na lista de categorias sem mês (FR-011) e no total da lista de transações filtrada só pela categoria, sem mês.
- A ordem por nome pode mudar em relação à de antes de 2026-11-13 em nomes que diferem só por acento ou maiúscula: a de antes dependia da configuração da máquina (FR-015).

## Critérios de sucesso

- **SC-001**: O usuário cria uma categoria utilizável (nome e cor) em um único passo, e ela aparece de imediato na lista.
- **SC-002**: Quantidade e saldo aparecem para 100% das categorias da lista, sem cálculo manual.
- **SC-003** (alterado em 2026-12-25): 100% das tentativas de excluir uma categoria em uso sem escolha são bloqueadas, e nenhuma exclusão, com ou sem escolha, deixa uma transação órfã.
- **SC-004**: Em uma lista de qualquer tamanho, o usuário localiza uma categoria digitando parte do nome ou filtrando por em uso/sem uso.
- **SC-005**: O usuário aponta a categoria mais ou menos ativa, em um mês ou em todo o período, com uma única ação de ordenação.
- **SC-006**: Com 50 categorias e 10.000 transações, uma página de 10 responde em até 200 ms (mediana de 20 requisições, ambiente local de desenvolvimento), com ou sem mês e em qualquer ordenação.
- **SC-007**: Para cada combinação de filtro coberta pelos testes, a quantidade, o saldo e a possibilidade de exclusão de cada categoria são os mesmos de antes de 2026-11-13, quando eram calculados em memória.
- **SC-008**: Nenhuma resposta de criação ou de edição traz quantidade, saldo ou possibilidade de exclusão, nem no OpenAPI; todos os itens da lista continuam a trazer os três.
- **SC-009** (2026-12-25): Depois de mover, a quantidade e a soma de todas as transações e o saldo de cada conta são iguais aos de antes; depois de excluir, a quantidade e a soma diminuem exatamente as das transações da categoria excluída.
- **SC-010** (2026-12-25): Em 100% dos pedidos recusados (cenário 16) e das falhas no meio (cenário 17), as categorias, as transações e os layouts ficam iguais aos de antes.
- **SC-011** (2026-12-25): Num banco com 20.000 transações, excluir uma categoria com 10.000 delas, excluindo-as ou movendo-as para uma categoria com as outras 10.000, responde em até 1 s (mediana de 5 execuções, ambiente local de desenvolvimento). Com mais transações que isso não há meta de tempo, e continua valendo o tudo ou nada (FR-024).
- **SC-012** (2026-12-25): Em cada uma destas disputas do FR-024, nenhuma transação fica órfã, duplicada ou perdida sem ter sido escolhida: dois pedidos iguais; dois com escolhas diferentes; dois que se cruzam (A para B e B para A), em que as duas categorias nunca somem juntas; o destino excluído durante a exclusão; e uma transação registrada, trocada de categoria ou excluída durante a exclusão.

## Fora de escopo

Múltiplos usuários, contas e permissões (modelo single-tenant, como no resto da aplicação).

Na alteração de 2026-12-25: desfazer a exclusão, mover só parte das transações ou para mais de uma categoria, criar a categoria de destino no mesmo pedido, excluir várias categorias de uma vez e mover as transações sem excluir a categoria.
