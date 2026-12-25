# Paginação e ordenação de listas

## Objetivo

Definir, num lugar só, como uma listagem da API é paginada e ordenada, para que toda listagem adote o mesmo comportamento sem redefini-lo. Esta feature não diz quais listagens a adotam: cada uma declara isso na sua própria spec, com o que é próprio dela (os campos de ordenação, a ordem padrão e os desempates). Uma listagem nova adota o padrão sem que esta feature precise mudar.

## Cenários

1. **Dado** uma lista com 60 itens que atendem aos filtros, **quando** o consumidor pede a página 3 com 25 itens por página, **então** recebe os itens 51 a 60 da ordem pedida e o total 60.
2. **Dado** a mesma lista, **quando** o consumidor pede a página 4, ou a página 2147483647 (o maior número aceito) com 100 por página, **então** recebe uma página vazia e o total 60, sem erro.
3. **Dado** a mesma lista, **quando** o consumidor não informa página nem tamanho, **então** recebe os 10 primeiros itens e o total 60.
4. **Dado** página menor que 1 ou maior que 2147483647, tamanho fora de 1 a 100 ou um valor que não seja número inteiro, **quando** a lista é pedida, **então** a solicitação é rejeitada com explicação.
5. **Dado** itens com valores iguais em todos os critérios de ordenação da lista, **quando** o consumidor percorre as páginas, **então** cada item aparece em exatamente uma página, sempre na mesma posição.
6. **Dado** textos "Banana", "Água", "agua", "água" e "Agua", **quando** a lista é ordenada por esse texto em ordem crescente, **então** a ordem é "agua", "Agua", "água", "Água", "Banana", e a decrescente é a inversa, em qualquer ambiente.
7. **Dado** um campo de ordenação que a lista não oferece, **quando** a lista é pedida, **então** a solicitação é rejeitada com explicação, e não ignorada.
8. **Dado** um valor inválido em `page`, `pageSize`, `orderBy` ou `asc`, **quando** a lista é pedida, **então** a chave do erro é o nome do parâmetro no contrato, e a descrição da API gerada usa o mesmo nome.

## Requisitos

### Paginação

- **FR-001**: Uma lista paginada DEVE aceitar, de forma opcional, os parâmetros de consulta `page`, o número da página, de 1 a 2147483647, e `pageSize`, o tamanho dela, de 1 a 100. Sem eles, valem `page=1` e `pageSize=10`.
- **FR-002**: A resposta DEVE ser um objeto com `items`, os itens da página pedida na ordem pedida, e `total`, a quantidade de itens que atendem a todos os filtros, somando todas as páginas. O total não depende da página pedida.
- **FR-003**: Uma página além da última, inclusive a maior aceita, DEVE vir com `items` vazio e o `total` correto, e não como erro.
- **FR-004**: `page` ou `pageSize` fora das faixas do FR-001, ou valores que não sejam números inteiros, DEVEM ser rejeitados (400), explicando o erro.
- **FR-005**: A paginação DEVE acontecer na fonte dos dados, depois dos filtros e da ordenação (FR-007): a API não carrega a lista inteira para devolver uma página.

### Ordem

- **FR-006**: Uma lista ordenável DEVE aceitar, de forma opcional, os parâmetros de consulta `orderBy`, o campo de ordenação, e `asc`, a direção (`true` crescente, `false` decrescente). Os campos oferecidos, a ordem padrão e os desempates são definidos pela própria lista. Um campo que a lista não oferece ou uma direção inválida DEVEM ser rejeitados (400).
- **FR-007**: Toda lista paginada ou ordenável DEVE ter ordem total: depois do campo pedido (ou da ordem padrão) e dos desempates da própria lista, o identificador do item desempata, em ordem crescente. Assim, para os mesmos dados, filtros e ordem, a posição de cada item é sempre a mesma.
- **FR-008**: A ordem alfabética de textos DEVE ser a do português do Brasil e a mesma em qualquer ambiente, sem depender da configuração da máquina. Compara-se primeiro sem acentos e sem diferenciar maiúsculas; depois, a letra sem acento vem antes da acentuada; por fim, a minúscula vem antes da maiúscula.
- **FR-009**: A ordenação DEVE acontecer na fonte dos dados, inclusive por valores calculados (somas e contagens), para que a paginação a respeite.

### Nomes dos parâmetros

- **FR-012**: A chave de cada erro em `errors` e o nome do parâmetro na descrição da API gerada (OpenAPI) DEVEM ser os do contrato: `page`, `pageSize`, `orderBy` e `asc`. O texto do erro, quando cita o parâmetro, usa o mesmo nome. Vale para toda lista paginada conforme o `docs/api.md`. Até 2026-12-25, os dois primeiros apareciam como `Page` e `PageSize`. Na consulta, os nomes continuam aceitos sem diferenciar maiúsculas.
- **FR-013**: A mudança da chave `Page` para `page` e de `PageSize` para `pageSize` nos erros é incompatível para quem lê essas chaves e sai sem versionar as rotas, por exceção à B2 aprovada pelo usuário em 2026-12-25; o caminho de migração é o consumidor ler as chaves do contrato. O contrato comum é republicado em `contracts/` (2.0.0), agora dizendo quais são as chaves.

### Adoção

- **FR-010**: Uma lista adota este padrão declarando, na sua própria spec, que é paginada e/ou ordenada conforme esta feature, com os seus campos, a sua ordem padrão e os seus desempates. O contrato comum (parâmetros e envelope) fica em `contracts/` desta feature, e o contrato de cada lista o referencia. Adotar o padrão NÃO DEVE exigir mudança nesta feature.
- **FR-011**: A lista que adota a paginação registra, na sua spec, se a mudança de formato da resposta é incompatível para os seus consumidores e como ela é versionada (B2).

## Regras de negócio e erros

- Os parâmetros inválidos dos FR-004 e FR-006 respondem 400, no formato de erro de parâmetro inválido do `docs/api.md`.
- Um consumidor que precise de todos os itens percorre as páginas com `pageSize=100` até chegar ao `total`.

## Critérios de sucesso

- **SC-001**: Em toda lista que adota o padrão, para cada combinação de filtro e ordenação coberta pelos testes, percorrer todas as páginas devolve exatamente os itens da lista completa, na mesma ordem, sem repetição nem omissão.
- **SC-002**: Numa lista com 10.000 itens, a consulta de uma página lê do banco só os itens da página, mais a contagem do total, sem trazer os demais itens para a API.
- **SC-003**: Uma lista nova passa nos testes do SC-001 sem nenhuma mudança nesta feature.
- **SC-004**: Em toda lista paginada, as chaves dos erros e os nomes no OpenAPI são exatamente os do contrato.

## Fora de escopo

- Quais listas adotam o padrão, os seus campos de ordenação e as metas de desempenho de cada uma: ficam na spec de cada lista.
- Os valores que o OpenAPI mostra para `orderBy`, que em algumas listas saem como número, e as chaves dos erros do corpo de uma requisição: ficam como estão.
- Paginação por cursor e ordenação por mais de um campo pedido pelo consumidor.
