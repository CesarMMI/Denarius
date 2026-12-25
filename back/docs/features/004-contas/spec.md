# Contas

## Objetivo

Registrar onde o dinheiro está (conta corrente, carteira, poupança) e saber o saldo de cada lugar. Uma conta tem nome, cor e um saldo que começa em zero e só muda pelas transações dela; por isso toda transação passa a pertencer a exatamente uma conta.

## Cenários

1. **Dado** nenhuma conta, **quando** o usuário cria uma com nome e cor, **então** ela aparece na lista com saldo zero.
2. **Dado** uma conta, **quando** o usuário a renomeia ou muda a cor, **então** ela mostra o novo nome e a nova cor, e o saldo não muda.
3. **Dado** uma requisição de criação ou edição de conta que informa um saldo, **quando** ela é processada, **então** o saldo informado é ignorado: o saldo continua sendo a soma das transações.
4. **Dado** uma conta, **quando** o usuário cria, edita (valor, data ou conta) ou exclui uma transação dela, **então** os saldos das contas envolvidas refletem a mudança na próxima listagem.
5. **Dado** uma conta com transações em agosto, em setembro (uma delas com data futura, ainda em setembro) e em outubro, e hoje sendo um dia de setembro, **quando** o usuário lista as contas com o mês de setembro, **então** cada conta mostra: o saldo ao fim de setembro (agosto e setembro inteiros, inclusive a transação futura), o movimento de setembro (só setembro) e o saldo de hoje (tudo com data até hoje, sem as futuras).
6. **Dado** um mês passado, **quando** o usuário lista as contas com ele, **então** o saldo ao fim do mês é o saldo com que a conta fechou aquele mês.
7. **Dado** uma conta sem transações, **quando** o usuário a exclui, **então** ela sai da lista. **Dado** uma conta com transações, **quando** o usuário tenta excluí-la, **então** a exclusão é recusada com o motivo.
8. **Dado** contas com e sem transações e com saldos positivos, negativos e zerados, **quando** o usuário busca por parte do nome, filtra por uso ou pelo sinal do saldo e ordena por nome ou por um dos saldos, **então** a lista reflete todas as escolhas juntas; sem resultado, vem vazia.
9. **Dado** uma transação sem conta, ou com uma conta inexistente, **quando** o usuário a cria ou edita, **então** a solicitação é rejeitada com explicação clara.
10. **Dado** transações em várias contas, **quando** o usuário filtra a lista de transações por uma conta, **então** só as transações dela aparecem, combinadas com os outros filtros; filtrando por uma conta inexistente, a lista vem vazia, como no filtro por categoria.
11. **Dado** transações registradas antes desta feature, **quando** a atualização é aplicada, **então** todas passam a pertencer a uma conta criada para elas ("Conta principal"), cujo saldo é a soma delas; num banco sem transações, nenhuma conta é criada.
12. **Dado** 30 contas que atendem aos filtros, **quando** o usuário pede a página 2 com 25 por página, **então** recebe as contas 26 a 30 da ordem pedida, com os mesmos saldos da lista completa, e o total 30.
13. **Dado** uma conta, com ou sem transações, **quando** o consumidor a cria, renomeia ou muda a cor, **então** a resposta traz o identificador, as datas de criação e de última alteração, o nome e a cor, e nada sobre as transações. Os saldos e a possibilidade de exclusão continuam na lista, com os valores certos.

## Requisitos

- **FR-001**: O sistema DEVE permitir criar uma conta informando nome e cor.
- **FR-002**: O sistema DEVE validar nome e cor da conta com as mesmas regras da categoria: nome obrigatório, sem espaços nas pontas e com no máximo 100 caracteres; cor hexadecimal válida, devolvida como `#RRGGBB` em maiúsculas.
- **FR-003**: O sistema DEVE permitir editar o nome e a cor de uma conta, com a mesma validação da criação.
- **FR-004**: O saldo NÃO DEVE poder ser informado nem alterado diretamente, na criação ou na edição: ele é sempre a soma dos valores das transações da conta, e uma conta nova tem saldo zero.
- **FR-005**: O sistema DEVE permitir ver a lista de todas as contas, cada uma com: saldo ao fim do mês pedido (todas as transações com data até o último dia do mês, inclusive as futuras), movimento do mês (só as transações do mês) e saldo de hoje (todas as transações com data até hoje, independente do mês pedido).
- **FR-006**: O mês é escolhido por uma data dentro dele, como o `dateRef` das listagens de categorias e transações. Sem mês informado, a lista DEVE usar o mês atual. "Hoje" e o mês atual vêm do fuso `America/Sao_Paulo`, como nos relatórios.
- **FR-016**: A lista de contas DEVE permitir buscar por parte do nome, sem diferenciar maiúsculas nem acentos e depois de remover os espaços das pontas do texto, como na lista de categorias. Sem resultado, a lista vem vazia.
- **FR-017**: A lista de contas DEVE permitir filtrar só as contas com pelo menos uma transação (de qualquer data), ou só as sem nenhuma.
- **FR-018**: A lista de contas DEVE permitir filtrar só as contas com saldo ao fim do mês positivo, só as com saldo negativo ou só as com saldo zero.
- **FR-019**: A lista de contas DEVE permitir ordenar por nome, saldo ao fim do mês, movimento do mês ou saldo de hoje, crescente ou decrescente, com padrão nome crescente. A ordem por nome é a alfabética de [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md); nos empates do critério pedido, desempata-se pelo nome e depois pela data de criação, ambos crescentes.
- **FR-020**: Todos os filtros da lista de contas DEVEM se combinar (só as contas que atendem a todos), e a filtragem e a ordenação DEVEM acontecer na fonte dos dados.
- **FR-007**: Cada conta da lista DEVE informar se pode ser excluída, pela regra do FR-008, independente do mês pedido.
- **FR-008**: O sistema DEVE permitir excluir uma conta sem transações e DEVE recusar, explicando o motivo, a exclusão de uma conta com uma ou mais transações, de qualquer data.
- **FR-009**: Editar ou excluir uma conta inexistente DEVE responder "não encontrada".
- **FR-010**: Toda transação DEVE pertencer a exatamente uma conta. Criar ou editar uma transação sem conta DEVE ser rejeitado (400); com uma conta inexistente, DEVE responder "não encontrada" (404).
- **FR-011**: O sistema DEVE permitir mover uma transação para outra conta ao editá-la.
- **FR-012**: As transações devolvidas pela listagem e pela criação e edição DEVEM informar o identificador da conta a que pertencem, como já fazem com a categoria. Os relatórios não mudam.
- **FR-013**: A lista de transações DEVE aceitar um filtro opcional por conta, combinado com os demais filtros. Uma conta inexistente no filtro devolve lista vazia, e não erro.
- **FR-014**: As transações existentes antes desta feature DEVEM ser atribuídas a uma conta "Conta principal", criada pela atualização só quando houver transações; nenhuma transação fica sem conta nem é perdida.
- **FR-015**: Os saldos e o filtro por conta DEVEM ser calculados na fonte dos dados, sem carregar as transações para somá-las.
- **FR-021**: A lista de contas DEVE ser paginada e ordenada conforme [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/spec.md), com os campos, a ordem padrão e os desempates do FR-019. Os saldos de cada conta não dependem da página.
- **FR-022**: O formato da resposta da lista muda de uma lista de contas para o envelope da paginação. A mudança é incompatível e sai sem versionar a rota, por exceção à B2 aprovada pelo usuário em 2026-11-13; o caminho de migração é o consumidor passar a ler os itens do envelope. O contrato é republicado em `contracts/` (2.0.0).
- **FR-023**: A resposta da criação e da edição DEVE trazer só o que é da própria conta: identificador, datas de criação e de última alteração, nome e cor. Os saldos e a possibilidade de exclusão NÃO DEVEM aparecer nela, nem zerados, e a descrição da API gerada (OpenAPI) não os anuncia ali. Só a lista os informa (FR-005 e FR-007), e os itens dela não mudam. O saldo zero de uma conta nova (FR-004) aparece na lista.
- **FR-024**: O FR-023 tira campos de uma resposta. A mudança é incompatível e sai sem versionar a rota, por exceção à B2 aprovada pelo usuário em 2026-12-25; o caminho de migração é o consumidor ler esses valores na lista, como já precisava fazer para ter os valores certos depois de uma edição. O contrato é republicado em `contracts/` (3.0.0).

## Regras de negócio e erros

- Nome ou cor inválidos, transação sem conta e exclusão de conta com transações: 400. Conta inexistente (na própria conta ou referenciada por uma transação): 404.
- Nomes de conta não precisam ser únicos, como nas categorias.
- "Mês" é o mês do calendário inteiro (`yyyy-MM`, ou uma data dentro dele, como o `dateRef` das listagens).
- Não há "reatribuir e excluir": para excluir uma conta, as transações dela precisam ser movidas ou excluídas antes.
- **Mudança incompatível aprovada pelo usuário (exceção à B2):** a conta é obrigatória já na criação e na edição de transações. Consumidores atuais que não enviam a conta passam a receber 400 até serem atualizados. A exceção, sem versionamento da API, é registrada no `plan.md`, com o contrato antes e depois em `contracts/`. O caminho de migração é o consumidor passar a enviar a conta; até lá, ele não consegue criar nem editar transações.

## Critérios de sucesso

- **SC-001**: O usuário cria uma conta utilizável (nome e cor) em um único passo, e ela aparece de imediato na lista com saldo zero.
- **SC-002**: Em 100% dos casos, os saldos de uma conta são iguais à soma das suas transações no recorte correspondente (fim do mês, mês, hoje), e nenhuma operação altera o saldo sem passar por uma transação.
- **SC-003**: 100% das transações têm conta, inclusive as existentes antes da atualização, e a soma dos saldos de todas as contas é igual à soma de todas as transações.
- **SC-004**: 100% das tentativas de excluir uma conta com transações são bloqueadas, sem transação perdida ou órfã.
- **SC-005**: Com 20 contas e 10.000 transações, a lista de contas responde em até 200 ms (mediana de 20 requisições, ambiente local de desenvolvimento), e a lista de transações filtrada por uma conta com 200 transações não tem o tempo dependente das transações das outras contas.
- **SC-006**: A atualização dos dados tem um caminho de volta verificado: revertida, as transações continuam todas lá, com os mesmos dados de antes, e as contas (inclusive as criadas depois da atualização) e a ligação das transações a elas deixam de existir.
- **SC-007**: Com 20 contas e 10.000 transações, uma página de 10 continua respondendo em até 200 ms, como no SC-005.
- **SC-008**: Nenhuma resposta de criação ou de edição traz saldo ou possibilidade de exclusão, nem no OpenAPI; todos os itens da lista continuam a trazer os três saldos e a possibilidade de exclusão.

## Fora de escopo

- Transferências entre contas, saldo inicial informado diretamente e tipos de conta (corrente, cartão, poupança).
- Filtro por conta nos relatórios e mudanças na listagem de categorias.
