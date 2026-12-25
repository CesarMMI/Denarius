# Gestão de categorias

Spec retroativa, derivada da implementação e dos testes.

## Objetivo

Criar, listar, editar e excluir categorias (nome e cor) e ver, em cada uma, quantas transações tem e quanto elas somam, com busca, filtro de uso e ordenação. Assim o usuário organiza as transações do seu jeito e vê para onde vai o dinheiro sem somar à mão.

## Cenários

1. **Dado** nenhuma categoria, **quando** o usuário cria uma com nome e cor, **então** ela aparece com esse nome e essa cor.
2. **Dado** uma categoria, **quando** o usuário a renomeia ou muda a cor, **então** ela mostra o novo nome e a nova cor em todos os lugares onde aparece.
3. **Dado** uma categoria sem transações, **quando** o usuário a exclui, **então** ela sai da lista.
4. **Dado** uma categoria com transações, **quando** o usuário tenta excluí-la, **então** a exclusão é recusada com o motivo.
5. **Dado** um nome em branco, longo demais ou uma cor inválida, **quando** o usuário cria ou edita, **então** a solicitação é rejeitada com explicação clara.
6. **Dado** uma categoria com três transações, **quando** a lista é exibida, **então** ela mostra quantidade três e o saldo somado; sem transações, mostra zero e zero.
7. **Dado** um mês pedido, **quando** a lista é exibida, **então** só as transações com data nesse mês entram nos totais.
8. **Dado** várias categorias, **quando** o usuário busca por parte do nome, filtra por "em uso" ou "sem uso" ou ordena, **então** a lista reflete a escolha.
9. **Dado** categorias com os nomes "Banana", "Água", "agua", "água" e "Agua", **quando** o usuário ordena por nome crescente, **então** a ordem é "agua", "Agua", "água", "Água", "Banana", e a decrescente é a inversa (regra de [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md), verificada aqui porque a ordem das categorias mudou).
10. **Dado** uma categoria com transações, **quando** o consumidor a encontra em qualquer página da lista, com ou sem mês, **então** ela mostra a mesma quantidade, o mesmo saldo e a mesma possibilidade de exclusão que na lista completa.
11. **Dado** uma categoria, com ou sem transações, **quando** o consumidor a cria, renomeia ou muda a cor, **então** a resposta traz o identificador, as datas de criação e de última alteração, o nome e a cor, e nada sobre as transações. A quantidade, o saldo e a possibilidade de exclusão continuam na lista, com os valores certos.
12. Casos-limite: busca ou filtro sem resultado devolve lista vazia, e não erro; transação no primeiro ou no último instante do mês entra nos totais desse mês; espaços nas pontas do nome são removidos.

## Requisitos

- **FR-001**: O sistema DEVE permitir criar uma categoria informando nome e cor.
- **FR-002**: O sistema DEVE rejeitar nome vazio, só com espaços ou com mais de 100 caracteres, explicando o erro.
- **FR-003**: O sistema DEVE remover os espaços no início e no fim do nome.
- **FR-004**: O sistema DEVE rejeitar uma cor que não seja um código de cor válido, explicando o erro.
- **FR-006**: O sistema DEVE permitir ver a lista completa de categorias, página a página (FR-016).
- **FR-007**: O sistema DEVE permitir renomear e/ou mudar a cor a qualquer momento, com a mesma validação da criação.
- **FR-008**: O sistema DEVE permitir excluir uma categoria sem transações.
- **FR-009**: O sistema DEVE recusar a exclusão de uma categoria com uma ou mais transações, explicando o motivo.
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

## Regras de negócio e erros

- Entrada inválida (nome, cor) e exclusão de categoria em uso: 400. Categoria inexistente: 404. As regras permanentes estão em [categoria](../../dominio/categoria.md) e os erros em [api.md](../../api.md).
- Nomes não precisam ser únicos. A cor é qualquer hexadecimal válido, sem paleta fixa.
- Um "mês" é o mês do calendário inteiro, e não uma janela de 30 dias.
- Não existe "reatribuir e excluir": as transações precisam ser removidas ou movidas antes.
- A ordem por nome pode mudar em relação à de antes de 2026-11-13 em nomes que diferem só por acento ou maiúscula: a de antes dependia da configuração da máquina (FR-015).

## Critérios de sucesso

- **SC-001**: O usuário cria uma categoria utilizável (nome e cor) em um único passo, e ela aparece de imediato na lista.
- **SC-002**: Quantidade e saldo aparecem para 100% das categorias da lista, sem cálculo manual.
- **SC-003**: 100% das tentativas de excluir uma categoria em uso são bloqueadas, sem transação perdida ou órfã.
- **SC-004**: Em uma lista de qualquer tamanho, o usuário localiza uma categoria digitando parte do nome ou filtrando por em uso/sem uso.
- **SC-005**: O usuário aponta a categoria mais ou menos ativa, em um mês ou em todo o período, com uma única ação de ordenação.
- **SC-006**: Com 50 categorias e 10.000 transações, uma página de 10 responde em até 200 ms (mediana de 20 requisições, ambiente local de desenvolvimento), com ou sem mês e em qualquer ordenação.
- **SC-007**: Para cada combinação de filtro coberta pelos testes, a quantidade, o saldo e a possibilidade de exclusão de cada categoria são os mesmos de antes de 2026-11-13, quando eram calculados em memória.
- **SC-008**: Nenhuma resposta de criação ou de edição traz quantidade, saldo ou possibilidade de exclusão, nem no OpenAPI; todos os itens da lista continuam a trazer os três.

## Fora de escopo

Múltiplos usuários, contas e permissões (modelo single-tenant, como no resto da aplicação).
