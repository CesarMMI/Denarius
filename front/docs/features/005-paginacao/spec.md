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

## Alteração de 2026-12-18: rolagem infinita, seleção e ordenação por coluna

As listas de transações, categorias e contas trocam o paginador pela rolagem infinita e ganham a seleção de linhas, a ordenação pelo cabeçalho das colunas, o cabeçalho fixo e um contador de itens, e os filtros delas ficam sempre à vista. A ordenação de transações por conta vem do back ([002, FR-024](../../../../back/docs/features/002-transacoes/spec.md), contrato 3.1.0). A seleção ainda não habilita nenhuma ação: ações em lote serão uma mudança própria. Os layouts de importação e a prévia da importação ([006](../006-importacao-de-transacoes/spec.md)) continuam com o paginador (FR-001 a FR-010). Esta alteração tira "Rolagem infinita" de "Fora de escopo".

### Cenários

Exemplos com uma lista de 120 transações que atendem aos filtros.

1. **Abrir**: a tabela mostra as 50 primeiras e, abaixo dela, "120 transações". O cabeçalho das colunas e o contador ficam à vista enquanto as linhas rolam.
2. **Rolar**: perto do fim das linhas carregadas, as 50 seguintes são pedidas e aparecem abaixo, com um indicador depois da última linha enquanto chegam. Depois da 120ª, nada mais é pedido.
3. **Falha ao carregar mais**: as linhas já carregadas ficam, e depois da última aparecem "Não foi possível carregar mais transações." e "Tentar de novo", que pede de novo só o lote que falhou. Enquanto o erro está à vista, rolar não pede o lote de novo.
4. **Filtrar ou ordenar**: mudar um filtro ou clicar num cabeçalho mostra as 50 primeiras do novo resultado, com a rolagem no topo, e limpa a seleção.
5. **Recarregar e salvar**: com 100 linhas carregadas e a rolagem no meio, "Recarregar", criar, editar, excluir e "Desfazer" trazem de novo pelo menos as 100 primeiras, sem mudar a posição da rolagem, e mantêm selecionadas as linhas marcadas que voltam entre elas.
6. **Ordenar pela coluna**: clicar em "Valor" ordena do maior para o menor, com a seta do cabeçalho mostrando a direção; clicar de novo inverte. Clicar em "Descrição" ordena de A a Z. Sempre há uma coluna ordenada: nenhum clique tira a ordenação.
7. **Selecionar linhas**: marcar 3 linhas mostra "120 transações · 3 selecionadas", e o checkbox do cabeçalho fica parcialmente marcado, com o nome "Selecionar as 50 carregadas".
8. **Marcar as carregadas**: com nada marcado e 50 linhas carregadas, o primeiro clique no checkbox do cabeçalho ("Selecionar as 50 carregadas") marca as 50 ("120 transações · 50 selecionadas"), e ele fica parcialmente marcado, agora com o nome "Selecionar todas as 120". As linhas que chegarem depois vêm desmarcadas.
9. **Marcar todas**: o clique seguinte marca as 120, inclusive as que não foram carregadas: o checkbox do cabeçalho fica marcado, com o nome "Desmarcar todas", o contador mostra "120 transações · 120 selecionadas", e as linhas que chegarem ao rolar já vêm marcadas. Desmarcar uma delas deixa "120 transações · 119 selecionadas" e o cabeçalho parcialmente marcado.
10. **Desmarcar todas**: com o checkbox do cabeçalho marcado, o clique seguinte desmarca tudo.
11. **Lista que cabe num lote**: com 30 transações, todas carregadas, o checkbox do cabeçalho se chama "Selecionar todas as 30", e o primeiro clique marca as 30 e o deixa marcado.
12. **Endereço antigo**: um endereço salvo com `?categoryId=<id>&page=3&pageSize=25` abre a lista do início, filtrada pela categoria, e `page` e `pageSize` saem do endereço.

**Casos-limite**
- Na primeira carga, sem itens e no erro, o contador não aparece e vale o estado da lista; sem linhas, o checkbox do cabeçalho fica desabilitado.
- Uma janela alta, ou que cresce depois da carga, pede o lote seguinte sem esperar rolagem, até as linhas passarem da área da lista ou a lista acabar.
- Entre dois lotes, a lista pode mudar em outra janela. Um item pode então faltar até "Recarregar", sem erro, como entre páginas; um item que chegaria de novo não se repete na tabela. O total do contador passa a ser o da última resposta.
- Um item criado, ou editado, que fica depois das linhas carregadas (uma transação antiga, com as recentes carregadas) só aparece ao rolar até ele, como hoje com o paginador.
- Com a lista filtrada por uma conta, ordenar por "Conta" inverte a seta sem mudar as linhas, porque todas têm a mesma conta e valem os desempates; o mesmo vale para "Categoria" com o filtro de categoria.
- Duas linhas com o mesmo nome têm checkboxes com o mesmo nome acessível, como as opções repetidas dos filtros.
- Clicar numa linha fora do checkbox não a seleciona.

### Requisitos

**Rolagem infinita**

- **FR-014**: Uma lista com rolagem infinita DEVE carregar em lotes de 50 itens, pedindo à API só o lote seguinte quando o usuário chega perto do fim das linhas carregadas, sem clique. Se as linhas carregadas não preenchem a área da lista, inclusive depois de a janela crescer, o lote seguinte DEVE ser pedido sem esperar rolagem. A lista termina quando um lote chega com menos de 50 itens ou quando as linhas carregadas alcançam o total da última resposta.
- **FR-015**: Enquanto um lote seguinte carrega, um indicador DEVE aparecer depois da última linha, e o mesmo lote NÃO DEVE ser pedido de novo. Na primeira carga, vale o estado de carregando da lista. Enquanto o primeiro lote de um novo resultado ou uma recarga (FR-018) carrega, o lote seguinte NÃO DEVE ser pedido, e a resposta que chegar de um filtro, de uma ordem ou de uma versão anterior da lista DEVE ser descartada.
- **FR-016**: Se um lote seguinte falhar, as linhas carregadas DEVEM continuar à vista, e depois da última DEVEM aparecer "Não foi possível carregar mais <itens>." e o botão "Tentar de novo", que pede de novo só esse lote. Enquanto o erro está à vista, nem a rolagem nem o preenchimento da área DEVEM pedir o lote; "Recarregar" também o tira. A falha da primeira carga continua sendo o estado de erro da lista.
- **FR-017**: Mudar um filtro ou a ordenação DEVE mostrar o primeiro lote do novo resultado, com a rolagem no topo, numa única consulta.
- **FR-018**: "Recarregar" e uma mudança aceita pela API (criar, editar, excluir, "Desfazer") DEVEM trazer de novo pelo menos tantos itens quantos estavam carregados, sem mudar a posição da rolagem, com as linhas atuais à vista até a nova versão chegar. Se qualquer consulta da recarga falhar, a lista DEVE ir para o seu estado de erro, como hoje, e "Recarregar" tenta de novo.
- **FR-019**: Um item que chega num lote seguinte e já está carregado (porque a lista mudou entre os lotes) NÃO DEVE aparecer duas vezes.
- **FR-020**: Uma lista com rolagem infinita NÃO DEVE ter paginador nem guardar `page` e `pageSize` no endereço. Esses parâmetros, num endereço salvo, DEVEM ser ignorados e retirados do endereço sem nova entrada no histórico, mantendo os outros parâmetros.

**Contador**

- **FR-021**: Abaixo da tabela, sempre à vista, DEVE aparecer o total da última resposta, que é o de itens que atendem aos filtros ("120 transações", "1 transação"), e, com linhas selecionadas, a quantidade delas ("120 transações · 3 selecionadas", "· 1 selecionada"). Numa recarga, o total anterior DEVE continuar até o novo chegar; na primeira carga, sem itens e no erro, o contador NÃO DEVE aparecer.

**Seleção**

- **FR-022**: Cada linha DEVE ter, na primeira coluna, um checkbox com um nome acessível que identifica a linha (declarado na spec de cada lista). Só o checkbox seleciona a linha.
- **FR-023**: O cabeçalho dessa coluna DEVE ter um checkbox desmarcado quando nada está selecionado, marcado quando todas as linhas da lista estão selecionadas (inclusive as não carregadas) e parcialmente marcado nos demais casos. O clique nele DEVE: com todas as linhas da lista selecionadas, desmarcar tudo; senão, se todas as linhas carregadas já estão selecionadas, selecionar todas as da lista; senão, selecionar todas as carregadas, que são todas as da lista quando ela inteira está carregada. O nome acessível e a dica dele DEVEM dizer o que o próximo clique faz: "Selecionar as <N> carregadas", "Selecionar todas as <total>" ou "Desmarcar todas".
- **FR-024**: Com todas as linhas da lista selecionadas pelo cabeçalho, as linhas que chegam depois (dos lotes seguintes, ou novas numa recarga, como uma criada ou restaurada por "Desfazer") DEVEM chegar marcadas, desmarcar uma linha DEVE manter as demais selecionadas, e o contador DEVE mostrar o total menos as desmarcadas. Fora disso, as linhas que chegam depois DEVEM chegar desmarcadas.
- **FR-025**: Mudar um filtro ou a ordenação DEVE limpar a seleção. "Recarregar" e as mudanças aceitas pela API (FR-018) DEVEM manter a seleção das linhas marcadas que voltam entre as linhas recarregadas; uma linha marcada que não volta (excluída, fora dos filtros ou depois das linhas recarregadas) sai da seleção.
- **FR-026**: Marcar e desmarcar linhas, inclusive todas, NÃO DEVE consultar a API. A seleção NÃO DEVE mudar as ações de cada linha e só habilita uma ação quando a spec da feature da lista a declara (desde 2026-12-22; até então, nenhuma).

**Ordenação por coluna**

- **FR-027**: As colunas que a API ordena DEVEM ser ordenáveis pelo cabeçalho, no lugar do menu "Ordenar: …", que sai. O clique num cabeçalho não ordenado DEVE ordenar por ele na primeira direção da coluna (texto de A a Z; números e datas do maior, ou mais recente, para o menor), e o clique no cabeçalho ordenado DEVE inverter a direção. Sempre há uma coluna ordenada, e a ordem padrão de cada lista é a de hoje.
- **FR-028**: O cabeçalho ordenado DEVE mostrar a direção com uma seta e informá-la a tecnologias assistivas, e cada cabeçalho ordenável DEVE ter um nome acessível de ação em português ("Ordenar por Valor"). As colunas de seleção e de ações NÃO DEVEM ser ordenáveis.

**Filtros e cabeçalho**

- **FR-029**: Os filtros DEVEM ficar sempre à vista, sem o botão "Exibir filtros"/"Ocultar filtros".
- **FR-030**: O cabeçalho das colunas DEVE ficar fixo no topo da tabela enquanto as linhas rolam.

**Adoção**

- **FR-031**: Uma lista adota este padrão declarando, na spec da sua feature, as colunas ordenáveis, o nome dos itens no contador e o nome acessível do checkbox de cada linha. O padrão é permanente e entra em `docs/design.md`.

### Critérios de sucesso

- **SC-005**: Rolar até o fim de uma lista com N itens faz ⌈N/50⌉ consultas, uma por lote, sem repetir nenhum; cada consulta traz no máximo 50 itens.
- **SC-006**: Abrir a lista, mudar um filtro ou mudar a ordenação fazem, cada um, uma única consulta, mais as dos lotes que uma janela alta pede para se preencher (FR-014). "Recarregar" com K itens carregados faz ⌈K/100⌉ consultas, de até 100 itens cada.
- **SC-007**: Marcar e desmarcar linhas, inclusive todas, não faz nenhuma consulta à API.
- **SC-008**: Com 1.000 linhas carregadas, marcar uma linha ou o checkbox do cabeçalho atualiza a tela em até 100 ms, medidos no navegador em 1366×768, e a recarga depois de excluir uma linha mostra a lista atualizada em até 1 s, no ambiente local de desenvolvimento. Acima de 1.000 linhas carregadas não há meta.

### Fora de escopo

Ações sobre as linhas selecionadas; selecionar um intervalo com Shift+clique; guardar a seleção ao sair da página; renderizar só as linhas visíveis (virtualização), salvo se o SC-008 falhar; avisar que um item salvo ficou depois das linhas carregadas; ordenar a lista de layouts de importação, que tem ordem fixa na API; filtros e ordenação no endereço.

## Alteração de 2026-12-22: ação sobre a seleção

A seleção passa a poder habilitar ações declaradas na spec de cada lista (FR-026). Com uma ação sem volta, esquecer que uma linha foi desmarcada deixa de ser inofensivo, e é isso que o FR-032 evita. Esta alteração substitui "A seleção ainda não habilita nenhuma ação" e o "Ações sobre as linhas selecionadas" de "Fora de escopo" da alteração de 2026-12-18. O FR-032 vale para as três listas com seleção, inclusive as que não declaram nenhuma ação.

- **FR-032**: Com todas as linhas da lista selecionadas pelo cabeçalho (FR-024), uma linha desmarcada DEVE continuar desmarcada depois de uma recarga, mesmo que não volte entre as linhas recarregadas, e chegar desmarcada quando for carregada de novo. Ela só deixa de contar como desmarcada quando se sabe que saiu da lista: foi excluída nesta página, ou a lista inteira foi lida, pela rolagem ou para uma ação, com tantos itens distintos quanto o total da última resposta, e ela não veio. Até lá, uma desmarcada que saiu da lista por outro motivo (editada para fora dos filtros, ou mudada em outra janela) faz o contador mostrar uma selecionada a menos, o que é aceito; o contador NÃO DEVE mostrar menos do que as linhas marcadas entre as carregadas. O FR-025 continua valendo para as linhas marcadas uma a uma. Até esta data, uma desmarcada que não voltava na recarga era esquecida e voltava a contar como selecionada.
- **SC-009**: Com todas selecionadas e uma desmarcada que a recarga deixou fora das linhas carregadas, o contador mostra o total menos uma, e a linha aparece desmarcada ao rolar até ela.
