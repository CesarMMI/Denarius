# Paginação de listas

## Objetivo

As listas da API passaram a ser paginadas ([back 005](../../../../back/docs/features/005-paginacao-e-ordenacao/spec.md), [`back/docs/api.md`](../../../../back/docs/api.md#paginação)): cada consulta devolve uma página, `{ items, total }`, e não mais a lista inteira. Esta feature define, num lugar só, como o front mostra uma lista paginada e como obtém uma lista completa quando precisa dela, para que toda página adote o mesmo comportamento sem redefini-lo. Ela não diz quais listas adotam o padrão: cada feature declara isso na sua própria spec. O front consome só o que o back já oferece e não muda o back.

## Cenários

Exemplos com uma lista de 60 itens que atendem aos filtros.

1. **Abrir**: a lista mostra os 10 primeiros itens e, abaixo dela, o paginador com "Itens por página" (10, 25, 50 ou 100), o intervalo "1 – 10 de 60" e os botões "Primeira página", "Página anterior", "Próxima página" e "Última página". O endereço não muda.
2. **Trocar de página**: "Próxima página" mostra os itens 11 a 20, com "11 – 20 de 60", e o endereço passa a ter `?page=2`, sem criar uma entrada no histórico do navegador. "Voltar" no navegador sai da página, e não volta para a página anterior da lista.
3. **Trocar o tamanho**: na página 3 de 10 (itens 21 a 30), escolher 25 por página mostra a página que contém o item 21, a página 1 de 25 (itens 1 a 25). O endereço passa a ter `?pageSize=25` e perde o `page`, porque a página é a primeira.
4. **Endereço salvo**: abrir o endereço com `?page=3&pageSize=25` mostra os itens 51 a 60, com "51 – 60 de 60".
5. **Endereço inválido**: um `page` que não seja um número inteiro de 1 a 2147483647 (o maior que a API aceita), ou um `pageSize` fora de 10, 25, 50 e 100, é ignorado: a lista abre com o valor padrão, e o endereço é corrigido.
6. **Filtrar e ordenar**: mudar um filtro ou a ordenação mostra a primeira página do novo resultado, e o `page` sai do endereço. O tamanho escolhido continua.
7. **Além da última página**: abrir `?page=99`, ou excluir o único item da última página, leva à última página que existe, com o endereço corrigido. Se não sobrar nenhum item, a lista mostra o seu estado vazio.
8. **Recarregar e salvar**: "Recarregar", criar, editar, excluir e "Desfazer" recarregam a página em uso, e não voltam à primeira.
9. **Lista completa**: um campo de escolha (como um filtro ou um campo de formulário) que oferece todos os itens de uma lista recebe todos eles, qualquer que seja a quantidade. Com até 100 itens, isso custa uma consulta.

**Casos-limite**
- Os outros parâmetros do endereço continuam lá quando a página ou o tamanho mudam.
- Os filtros e a ordenação não ficam no endereço, como hoje. Por isso, um endereço salvo com `page` abre aquela página da lista com os filtros e a ordenação padrão.
- Entre duas consultas, a lista pode mudar em outra janela. Um item pode então repetir-se ou faltar entre páginas vizinhas até "Recarregar", sem erro.
- Na lista completa, se qualquer consulta falhar, a lista inteira é tratada como falha, e nunca como uma lista parcial.

## Requisitos

### Lista paginada

- **FR-001**: Uma lista paginada DEVE mostrar, abaixo das linhas, o paginador do Angular Material em português, sempre à vista: quando as linhas não cabem, só elas rolam, e o paginador fica fixo abaixo delas. Ele tem "Itens por página" com as opções 10, 25, 50 e 100, o intervalo "<primeiro> – <último> de <total>" e os botões "Primeira página", "Página anterior", "Próxima página" e "Última página", com esses nomes acessíveis.
- **FR-002**: A lista DEVE começar na página 1 com 10 itens por página e pedir à API só a página em uso, com o tamanho em uso.
- **FR-003**: A página e o tamanho DEVEM ficar no endereço como `page` e `pageSize`, só quando diferentes do padrão (1 e 10), sem criar entradas no histórico do navegador e sem remover os outros parâmetros do endereço. Abrir um endereço com eles DEVE mostrar aquela página com aquele tamanho.
- **FR-004**: Um `page` ou `pageSize` inválido no endereço (FR-001 e cenário 5) DEVE ser ignorado em favor do padrão, e o endereço DEVE ser corrigido.
- **FR-005**: Trocar o tamanho DEVE mostrar a página que contém o primeiro item da página em uso.
- **FR-006**: Mudar um filtro ou a ordenação DEVE voltar à página 1, mantendo o tamanho.
- **FR-007**: Quando a página em uso fica além da última e a lista tem itens, a lista DEVE ir para a última página e corrigir o endereço.
- **FR-008**: Recarregar a lista, por "Recarregar" ou depois de uma mudança aceita pela API, DEVE manter a página e o tamanho em uso (sujeito ao FR-007).
- **FR-009**: Enquanto uma nova página carrega, o paginador DEVE continuar à vista, com o total anterior. Sem itens (total 0) e no erro, o paginador NÃO DEVE aparecer, e vale o estado vazio ou de erro da lista.
- **FR-010**: Escolher de novo a página ou o tamanho em uso NÃO DEVE refazer a consulta.

### Lista completa

- **FR-011**: Quem precisa de todos os itens de uma lista (para um campo de escolha ou para dar nome e cor a uma linha) DEVE obtê-los percorrendo as páginas com 100 itens por página até chegar ao total, como `back/docs/api.md` indica.
- **FR-012**: Se qualquer consulta da lista completa falhar, a lista completa DEVE ser tratada como falha, com o estado de erro de quem a usa.

### Adoção

- **FR-013**: Uma página adota este padrão declarando, na spec da sua feature, quais das suas listas são paginadas e quais listas completas ela usa. Adotar o padrão NÃO DEVE exigir mudança nesta feature. O paginador é um padrão permanente de interface e entra em `docs/design.md`.

## Critérios de sucesso

- **SC-001**: Abrir uma lista paginada, trocar de página, trocar o tamanho, mudar um filtro ou a ordenação fazem, cada um, uma única consulta à API. A exceção é a correção do FR-007, que faz uma consulta a mais.
- **SC-002**: Com 10 mil itens na lista, a tela recebe da API no máximo 100 itens por consulta.
- **SC-003**: Uma lista completa com N itens custa ⌈N/100⌉ consultas, e uma só quando N ≤ 100; 100% dos itens que a API tem chegam a quem a usa.
- **SC-004**: Um endereço com `page` e `pageSize`, copiado e aberto em outra aba, mostra a mesma página da mesma lista, com os mesmos filtros e a mesma ordenação padrão.

## Fora de escopo

- Quais listas adotam o padrão e as metas de cada uma: ficam na spec de cada feature.
- O back. Os filtros e a ordenação no endereço. Rolagem infinita. Ir direto para uma página digitando o número.
