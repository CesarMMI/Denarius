# Gestão de categorias

## Objetivo

Quem organiza as finanças por categorias abre `/categories` pelo menu e vê cada categoria na sua cor, com a quantidade de transações e o saldo; busca, filtra e ordena a lista; cria, edita e exclui categorias (com "Desfazer"); e vai da quantidade de uma categoria às transações dela. A página consome a API de categorias ([contrato](../../../../back/docs/features/001-categorias/contracts/categories-api.yaml), [`back/docs/api.md`](../../../../back/docs/api.md)) e não muda o back. Retroativa: descreve o que a tela faz; as marcas "Desvio" dizem onde o código ainda difere do esperado.

## Cenários

1. **Abrir**: ao escolher "Categorias" no menu, a página abre em `/categories`, com o item marcado como página atual. Cada linha mostra o nome num rótulo nas cores da categoria, a quantidade e o saldo em BRL (ex.: "R$ 1.842,55"), em ordem de nome A–Z; saldo negativo em vermelho.
2. **Estados da lista**: carregando sem linhas mostra um indicador; sem categorias, "Nenhuma categoria encontrada."; com falha, "Não foi possível carregar as categorias." e o "Recarregar" do cabeçalho busca de novo.
3. **Criar**: "Nova categoria" abre o diálogo com "Nome" vazio, contador "0/100" e a primeira cor da paleta marcada. Com nome e cor (da paleta ou "Cor personalizada"), "Salvar" cria a categoria, mostra "Categoria criada." e atualiza a lista. Sem nome, o diálogo continua aberto, nada é enviado e o campo mostra "Informe um nome".
4. **Editar**: "Editar" abre "Editar categoria" com nome e cor atuais (a cor marcada na paleta, se fizer parte dela); "Salvar" mostra "Categoria salva." e atualiza a lista. "Cancelar" ou fechar o diálogo não envia nada nem mostra mensagem.
5. **Salvar com recusa**: se a API recusa, o diálogo continua aberto com o que foi digitado, aparece a mensagem da API (ou "Não foi possível salvar a categoria.") com "Fechar", e a lista não recarrega.
6. **Excluir**: "Excluir" numa categoria sem transações a exclui na hora, sem confirmação, atualiza a lista e mostra "Categoria excluída." por 5 s com "Desfazer". "Desfazer" cria de novo uma categoria com o mesmo nome e a mesma cor, mostra "Categoria restaurada." e atualiza a lista.
7. **Exclusão bloqueada**: com transações em qualquer mês, "Excluir" fica desabilitado, com a dica "Não é possível excluir uma categoria com transações, mesmo que em outros meses."; escolhê-lo não faz nada. Se a API recusar mesmo assim (lista desatualizada), aparece a mensagem dela (ou "Não foi possível excluir a categoria.") com "Fechar", sem recarregar a lista.
8. **Mês**: sem mês escolhido, quantidade e saldo somam todo o período e o campo "Mês" mostra "Todos os meses". Escolhido um mês (visão dos meses do ano), o campo mostra "MM/aaaa" e a lista traz quantidade e saldo só daquele mês, com as categorias sem transações nele zeradas e "Excluir" ainda desabilitado se tiverem transações em outros meses. "Limpar mês" volta aos totais. Escolher de novo o mesmo mês não refaz a consulta. Desvio: escolher um dia na visão de dias (botão do ano) muda o texto do campo sem mudar o filtro (FR-016).
9. **Buscar, filtrar, ordenar**: os filtros começam ocultos ("Exibir filtros"/"Ocultar filtros"). "Nome" recarrega após 300 ms de pausa ou ao sair do campo; "Transações no período" ("Todas", "Com transações", "Sem transações") e "Mês" recarregam na hora; cada filtro preenchido tem o seu botão de limpar ("Limpar nome", "Limpar transações no período", "Limpar mês"). Ocultar os filtros não os limpa. O menu de ordenação oferece "Nome (A–Z)" (padrão), "Nome (Z–A)", "Mais transações primeiro", "Menos transações primeiro", "Maior saldo primeiro" e "Menor saldo primeiro"; o botão se chama "Ordenar: …" e o menu marca a opção em uso. Escolher de novo a ordenação em uso, ou terminar a digitação com o texto já aplicado, não refaz a consulta.
10. **Ir às transações**: a quantidade de cada categoria é um link para `/transactions?categoryId=<id>` ([003](../002-transacoes/spec.md)). Desvio: com um mês escolhido, o esperado é `&month=YYYY-MM`, e hoje o link leva só a categoria (FR-004).

Casos-limite:

- Nomes e mensagens da API são exibidos como texto: `<b>teste</b>` aparece literalmente no rótulo.
- O "Nome" para em 100 caracteres, contando espaços ("100/100"). Um nome só com espaços passa pelo diálogo e a API o recusa; a página mostra a mensagem dela. A API remove os espaços das pontas, e a lista mostra o nome como ela o salvou.
- A paleta padrão (11 cores, a primeira é a inicial: #F4511E, #F6BF26, #43A047, #8E24AA, #1E88E5, #D81B60, #00897B, #FB8C00, #C0CA33, #78909C, #E53935) vem com a aplicação, é buscada na primeira abertura do diálogo e reaproveitada. Se não carregar, a falha é silenciosa: só a "Cor personalizada" fica disponível e a categoria nova começa em preto. Se a paleta chegar depois de o usuário escolher uma "Cor personalizada" numa categoria nova, a escolha volta para a primeira cor da paleta.
- Uma categoria com cor fora da paleta abre na edição sem cor da paleta marcada, com a cor dela na "Cor personalizada".
- O rótulo usa tons claro e escuro da cor da categoria (trocados no tema escuro), então o tom exibido não é exatamente a cor escolhida.
- O "Excluir" desabilitado continua mostrando a dica ao apontar ou ao chegar pelo Tab. Um segundo clique no "Excluir" da mesma linha, antes de a lista recarregar, não envia outro pedido.
- "Desfazer" cria uma categoria com outra identidade e data de criação (a API não restaura); como só se exclui categoria sem transações, nenhuma transação é afetada.
- Só uma mensagem aparece por vez; uma nova substitui a anterior, e uma exclusão cuja mensagem foi substituída não pode mais ser desfeita.
- Ao recarregar (por "Recarregar", salvar, excluir ou desfazer), as linhas atuais ficam visíveis sem indicador até a nova lista chegar; já uma mudança de filtro ou de ordenação troca as linhas pelo indicador.
- A busca por nome não diferencia maiúsculas de minúsculas; "MERCADO" e "mer" encontram "Mercado". Uma busca só com espaços equivale a não buscar. Busca ou filtros sem resultado mostram "Nenhuma categoria encontrada.", e não um erro.
- Com muitas categorias, a lista rola dentro do cartão e o cabeçalho e os filtros continuam visíveis; a lista não é paginada. Um nome muito longo alarga a coluna "Nome" e o cartão rola na horizontal.
- Duas categorias com o mesmo nome e a mesma cor são permitidas e só se distinguem pela quantidade e pelo saldo. A quantidade aparece sem separador de milhar ("1234"); só o saldo tem formato pt-BR. A quantidade "0" continua sendo link e abre as transações com a lista vazia.
- Com os filtros ocultos, nada indica que a lista continua filtrada (indicador: trabalho futuro).
- Filtros e ordenação valem só enquanto a página está aberta: não vão para o endereço e voltam ao padrão a cada visita.
- Acessibilidade, a do Material (foco preso no diálogo e devolvido ao botão; mensagens anunciadas sem mover o foco). Pontos fracos, trabalho futuro de uma feature própria (junto com a 003): link da quantidade anunciado só pelo número, foco perdido depois de excluir, "Desfazer" com 5 s fixos, #F6BF26 e #C0CA33 com cerca de 1,7:1 de contraste no diálogo, estados da lista não anunciados e título da aba fixo em "Denarius".

## Requisitos

- **FR-001**: A aplicação DEVE oferecer a página de categorias em `/categories`, com o título visível "Categorias" no cabeçalho da página e o item "Categorias" no menu, depois de "Relatórios" e "Transações", marcado como página atual enquanto ela está aberta; a página DEVE ser carregada só quando aberta.
- **FR-002**: A página DEVE listar as categorias na ordem em que a API as devolve, numa tabela com as colunas "Nome", "Transações" e "Saldo" e as ações de cada linha.
- **FR-003**: O nome de cada categoria DEVE aparecer num rótulo com um tom claro e um tom escuro da cor da categoria, trocados no tema escuro, com contraste de pelo menos 7:1 entre texto e fundo, qualquer que seja a cor.
- **FR-004**: A coluna "Transações" DEVE mostrar a quantidade de transações da categoria no período (o mês escolhido ou, sem mês, todo o período) como um link para a página de transações filtrada pela categoria e pelo mesmo período: `/transactions?categoryId=<id>`, com `&month=YYYY-MM` quando há mês escolhido ([003](../002-transacoes/spec.md)). Desvio: hoje o link leva só a categoria (`categories-table.html:14`).
- **FR-005**: A coluna "Saldo" DEVE mostrar o saldo da categoria no mesmo período, em BRL com formatação pt-BR, em vermelho quando negativo.
- **FR-006**: A tabela DEVE mostrar, no lugar das linhas, um indicador de carregamento enquanto a lista carrega sem linhas a mostrar, "Nenhuma categoria encontrada." quando a lista vem vazia e "Não foi possível carregar as categorias." quando ela falha; o botão "Recarregar" do cabeçalho DEVE buscar a lista de novo, com os filtros e a ordenação em uso.
- **FR-007**: O cabeçalho DEVE oferecer "Nova categoria", que abre o diálogo "Nova categoria", e cada linha DEVE oferecer "Editar", que abre o diálogo "Editar categoria" com o nome e a cor da categoria.
- **FR-008**: O diálogo DEVE ter o campo "Nome", obrigatório e limitado a 100 caracteres, com um contador "N/100"; salvar com o nome vazio DEVE mostrar "Informe um nome", manter o diálogo aberto e não enviar nada.
- **FR-009**: O diálogo DEVE oferecer as cores da paleta padrão, com a escolhida marcada, e uma "Cor personalizada" livre; uma categoria nova DEVE começar com a primeira cor da paleta, ou com preto se a paleta não carregar, e a "Cor personalizada" DEVE continuar disponível sem a paleta.
- **FR-010**: "Salvar" DEVE enviar o nome e a cor à API, criando ou atualizando a categoria. Depois de "Salvar", o diálogo DEVE continuar aberto até a resposta da API, sem aceitar um segundo "Salvar", e fechar só quando ela aceitar; na recusa, DEVE continuar aberto com o que foi digitado e mostrar a mensagem de erro (FR-014). "Cancelar", ou fechar o diálogo sem um "Salvar" em andamento, NÃO DEVE enviar nada. Durante a espera, "Salvar" DEVE mostrar um spinner, e nem um segundo "Salvar", nem "Cancelar", nem Esc, nem um clique fora DEVEM ter efeito; assim, nenhuma resposta chega com o diálogo já fechado ([salvar-fecha-antes-da-resposta](../../bugs/salvar-fecha-antes-da-resposta.md)). A mesma regra vale para as transações e as contas.
- **FR-011**: Depois de uma criação ou edição aceita, a página DEVE mostrar "Categoria criada." ou "Categoria salva." por 3 segundos e recarregar a lista.
- **FR-012**: Cada linha DEVE oferecer "Excluir", que exclui a categoria na hora, sem confirmação; o botão DEVE ficar desabilitado para uma categoria com transações em qualquer mês, mesmo fora do mês escolhido, com a dica "Não é possível excluir uma categoria com transações, mesmo que em outros meses.". Do clique até a categoria sair da lista ou até a recusa, um novo clique no "Excluir" da mesma linha NÃO DEVE enviar outro pedido, e a página DEVE mostrar que a exclusão está em andamento.
- **FR-013**: Depois de uma exclusão aceita, a página DEVE recarregar a lista e mostrar "Categoria excluída." por 5 segundos, com a ação "Desfazer"; "Desfazer" DEVE criar de novo uma categoria com o mesmo nome e a mesma cor, mostrar "Categoria restaurada." por 3 segundos e recarregar a lista. Durante a restauração, a página DEVE mostrar que ela está em andamento.
- **FR-014**: Quando a API recusar ou falhar ao criar, editar, excluir ou desfazer, a página DEVE mostrar por 5 segundos, com a ação "Fechar", a mensagem de erro da API ou, sem ela, "Não foi possível salvar a categoria." (criar, editar e desfazer) ou "Não foi possível excluir a categoria." (excluir), sem recarregar a lista.
- **FR-015**: O cabeçalho DEVE ter o botão "Exibir filtros"/"Ocultar filtros"; os filtros DEVEM começar ocultos, e ocultá-los NÃO DEVE limpá-los: a lista continua filtrada e, ao exibi-los de novo, eles aparecem como estavam.
- **FR-016**: Os filtros DEVEM ser "Nome" (parte do nome), "Transações no período" ("Todas", "Com transações" ou "Sem transações") e "Mês" (mostrado como MM/aaaa, "Todos os meses" quando vazio, escolhido na visão dos meses do ano); cada filtro preenchido DEVE oferecer um botão para limpá-lo, e filtros vazios NÃO DEVEM ser aplicados. No "Mês", escolher um dia na visão de dias, aberta pelo botão do ano, DEVE aplicar o mês daquele dia, com o "Limpar mês" à vista, e o campo e a lista DEVEM sempre concordar; um dia do mês já aplicado não muda nada (FR-023). Desvio: `shared/month-field/month-field.html` só grava o valor em `monthSelected`, então um dia escolhido muda o texto do campo sem mudar o filtro (não reproduzido); vale também para transações e relatórios.
- **FR-017**: Cada mudança de filtro DEVE recarregar a lista com todos os filtros combinados, filtrada pela API; a busca por nome DEVE esperar uma pausa de 300 ms na digitação, ou a saída do campo, antes de recarregar, e DEVE encontrar os nomes que contêm o texto sem diferenciar maiúsculas de minúsculas nem acentos ("educacao" encontra "Educação"), como a busca por descrição das transações. A página envia o texto como foi digitado; a regra é da API.
- **FR-018**: Com um mês escolhido, a quantidade, o saldo, o filtro "Transações no período" e a ordenação por quantidade ou por saldo DEVEM considerar só as transações daquele mês do calendário.
- **FR-019**: O cabeçalho DEVE ter um menu de ordenação com "Nome (A–Z)" (o padrão), "Nome (Z–A)", "Mais transações primeiro", "Menos transações primeiro", "Maior saldo primeiro" e "Menor saldo primeiro"; o botão DEVE se identificar pela ordenação em uso ("Ordenar: …"), o menu DEVE marcar a opção em uso, e escolher outra opção DEVE recarregar a lista ordenada pela API; escolher de novo a opção em uso NÃO DEVE recarregar (FR-023).
- **FR-020**: Os botões só com ícone da página DEVEM ter um nome acessível: "Recarregar", "Exibir filtros"/"Ocultar filtros", "Ordenar: …", "Editar" e "Excluir", que também aparecem como dica (no "Excluir" desabilitado, a dica é a explicação do bloqueio, e o nome continua "Excluir"), e "Limpar nome", "Limpar transações no período" e "Limpar mês", sem dica. No diálogo, as cores DEVEM ficar num grupo chamado "Cor", cada cor da paleta DEVE se identificar pelo seu código hexadecimal e informar se está escolhida, também para tecnologias assistivas, e o seletor livre DEVE se chamar "Cor personalizada". Os nomes acessíveis do calendário do campo "Mês" DEVEM estar em português (por exemplo, "Abrir calendário"), em todos os calendários da aplicação.
- **FR-021**: Os nomes das categorias e as mensagens vindas da API DEVEM ser exibidos como texto, nunca interpretados.
- **FR-022**: A página DEVE usar só o que a API de categorias já oferece, sem mudar o back; a API continua sendo a autoridade sobre a validação do nome e da cor, a recusa da exclusão de categorias em uso, a regra da busca por nome (FR-017) e o cálculo da quantidade e do saldo.
- **FR-023**: Escolher de novo a ordenação em uso, ou o mesmo mês, NÃO DEVE refazer a consulta, e a lista DEVE ficar como está; o "Nome" também NÃO DEVE refazer a consulta quando o texto aplicado não mudou.

## Fluxo e estados

Página `/categories`, com identidade visual em [`docs/design.md`](../../design.md): cabeçalho com "Recarregar", "Exibir filtros"/"Ocultar filtros", o menu "Ordenar: …" e "Nova categoria"; painel de filtros (oculto de início); tabela com "Nome" (rótulo colorido), "Transações" (link), "Saldo" e as ações "Editar" e "Excluir". O diálogo de criação e edição tem "Nome" com contador, a paleta de cores, a "Cor personalizada", "Cancelar" e "Salvar". Estados da lista e mensagens: ver Cenários 2 a 7. O alvo são navegadores desktop, nos temas claro e escuro do sistema. Quem pode gerenciar as categorias (usuários, permissões) está fora da aplicação. O detalhe da interface está em [`contracts/categories-ui.md`](./contracts/categories-ui.md).

## Critérios de sucesso

- **SC-001**: A partir de qualquer página, o usuário chega à lista de categorias com um clique no menu, e 100% das categorias que a API devolve aparecem com nome, quantidade de transações e saldo.
- **SC-002**: Criar uma categoria leva três ações a partir da lista ("Nova categoria", digitar o nome e "Salvar"), porque a cor já vem escolhida.
- **SC-003**: 100% das tentativas de excluir uma categoria com transações são impedidas: pelo botão desabilitado ou, com a lista desatualizada, pela recusa da API, explicada ao usuário.
- **SC-004**: Uma exclusão feita por engano pode ser desfeita com uma ação, em até 5 segundos, enquanto a mensagem dela está à vista, e a categoria volta com o mesmo nome e a mesma cor.
- **SC-005**: 100% dos nomes de categoria, em qualquer cor, inclusive preto e branco, têm contraste de pelo menos 7:1 entre o texto e o fundo, nos temas claro e escuro.
- **SC-006**: Cada mudança de filtro ou de ordenação gera uma única nova consulta da lista, digitar na busca por nome gera no máximo uma consulta por pausa de 300 ms na digitação, e escolher de novo a ordenação em uso ou o mesmo mês, ou terminar a digitação com o texto já aplicado, não gera nenhuma.
- **SC-007**: 100% das falhas ao carregar a lista, salvar, excluir ou desfazer terminam numa mensagem ao usuário; nenhuma passa em silêncio (a falha da paleta, silenciosa por decisão do usuário, fica de fora).
- **SC-008**: O usuário chega às transações de qualquer categoria da lista com um clique.
- **SC-009**: A página de categorias só é baixada quando o usuário a abre, e a paleta de cores, só quando ele abre o diálogo pela primeira vez.

Não há meta de tempo (uso pessoal, dezenas de categorias): SC-006 e SC-009 ocupam esse lugar, e a falta de paginação só é revista se uma medição mostrar lentidão.

## Fora de escopo

O back; um indicador de filtro em uso com os filtros ocultos; um nome para cada cor da paleta (hoje, o código hexadecimal); os pontos fracos de acessibilidade dos Casos-limite; permissões e contas.

## Alteração de 2026-11-16: paginação

A API passou a devolver a lista de categorias em páginas ([back 001](../../../../back/docs/features/001-categorias/spec.md), contrato 2.0.0). A página de categorias adota a paginação do front ([005](../005-paginacao/spec.md)). Esta alteração substitui "a lista não é paginada", nos Casos-limite, e a frase "a falta de paginação só é revista se uma medição mostrar lentidão", abaixo do SC-009.

- **FR-024**: A lista da página de categorias DEVE ser paginada conforme a [005](../005-paginacao/spec.md). O mês, os filtros e a ordenação continuam como estão, e mudá-los volta à página 1.
- **SC-010**: Abrir a página de categorias traz da API no máximo uma página da lista, qualquer que seja a quantidade de categorias.

## Alteração de 2026-11-29: peças compartilhadas

A página de transações usa a lista de categorias e, até aqui, tirava essas peças de dentro desta feature, por uma exceção à F1 aprovada em 2026-10-05. Elas passam a ser compartilhadas, a exceção se encerra e sai do código o pedido de recarregar a paleta, que nada usa. É só organização: nada muda para o usuário.

- **FR-025**: As páginas de categorias e de transações DEVEM manter o comportamento, os textos e as consultas à API que têm hoje.
- **SC-011**: A suíte que já existe passa sem nenhum teste removido ou enfraquecido, exceto o do pedido de recarregar a paleta, que sai junto com ele (aprovado pelo usuário em 2026-11-29), e nenhum arquivo de `transactions/` importa de `categories/`.

## Alteração de 2026-12-18: rolagem infinita, seleção e ordenação por coluna

A lista de categorias adota o padrão de listas da [005](../005-paginacao/spec.md) (alteração de 2026-12-18). Esta alteração substitui a paginação (FR-024 e SC-010), o botão de filtros (FR-015 e "os filtros começam ocultos" no cenário 9), o menu de ordenação (FR-019, o cenário 9 e o "Ordenar: …" do FR-020) e o "Exibir filtros"/"Ocultar filtros" do FR-020. Os filtros, o mês e as ordens que a API oferece continuam os mesmos.

- **FR-026**: A lista de categorias DEVE seguir a rolagem infinita, a seleção, a ordenação por coluna, os filtros à vista, o cabeçalho fixo e o contador da [005](../005-paginacao/spec.md) (FR-014 a FR-030). As colunas ordenáveis são "Nome" (o padrão, de A a Z), "Transações" e "Saldo"; o contador conta "categorias" ("1 categoria"); e o checkbox de cada linha se chama "Selecionar <nome>".
- **SC-012**: Abrir a página de categorias traz da API no máximo 50 categorias, qualquer que seja a quantidade.

## Alteração de 2026-12-25: excluir com transações

A API passou a aceitar a exclusão de uma categoria com transações, desde que o pedido diga o que fazer com elas: excluí-las junto ou movê-las para outra categoria ([contrato 3.1.0](../../../../back/docs/features/001-categorias/contracts/categories-api.yaml)). A página deixa de bloquear o "Excluir" e pede essa escolha num diálogo. As duas opções valem para as transações de todos os meses e não têm volta.

Esta alteração substitui a exclusão bloqueada: o cenário 7, o "Excluir" ainda desabilitado do cenário 8, o botão desabilitado e a dica do bloqueio (FR-012 e FR-020), o caso-limite do "Excluir" desabilitado e o SC-003. Muda também o FR-014 na exclusão: um 404 passa a recarregar a lista (FR-032), e um 400 na exclusão na hora leva ao diálogo no lugar da mensagem (FR-033). Excluir uma categoria sem transações continua igual, com "Desfazer" (cenário 6, FR-013 e SC-004), a não ser quando ela já não existe (FR-032).

### Cenários

11. **Excluir com transações**: "Excluir" numa categoria com transações, de qualquer mês, mostra o andamento na linha e abre o diálogo "Excluir a categoria Lazer?". Ele diz "Esta categoria tem 1.234 transações, somando todos os meses." e "Esta ação não pode ser desfeita.", e oferece "Mover para outra categoria", já marcada, com o campo "Categoria de destino" vazio, e "Excluir as transações também".
12. **Mover**: com o destino escolhido, "Mover e excluir" passa todas as transações para ele e exclui a categoria. Enquanto "Mover para outra categoria" está marcada, o diálogo avisa "Os gastos por categoria dos relatórios mudam, também os de meses passados.". O diálogo fecha, a página mostra "Categoria excluída. Transações movidas para Mercado." e a lista recarrega, com as transações já somadas em "Mercado". Sem destino, o campo mostra "Escolha uma categoria de destino", e nada é enviado.
13. **Excluir junto**: marcar "Excluir as transações também" tira o campo do destino e mostra o aviso "Os saldos das contas e os relatórios mudam, também os de meses passados.". "Excluir tudo" exclui a categoria e as transações, e a página mostra "Categoria e transações excluídas.".
14. **Sem para onde mover**: na única categoria cadastrada, o diálogo diz "Não há outra categoria para onde mover as transações." e oferece só excluir tudo, com o mesmo aviso.
15. **Desistir**: "Cancelar", Esc ou um clique fora fecham o diálogo sem enviar nada, e a linha volta ao normal.
16. **Falha antes do diálogo**: se a quantidade ou as outras categorias não puderem ser buscadas, a página mostra "Não foi possível buscar as transações da categoria. Tente novamente." com "Fechar". O diálogo não abre, e nada é excluído.
17. **Falha ao confirmar**: sem resposta da API, ou com um erro dela, o diálogo continua aberto, com a escolha feita, e a página mostra a mensagem da API ou "Não foi possível excluir a categoria.". Como a exclusão pode ter acontecido sem a resposta chegar, "Cancelar" depois disso recarrega a lista.
18. **Tela desatualizada ao confirmar**: se o destino foi excluído em outra aba, o diálogo fecha, a página mostra "Categoria de destino não encontrada." e a lista recarrega. Se foi a própria categoria, a mensagem é "A categoria já tinha sido excluída. Confira as transações.".
19. **Lista desatualizada**: se a lista mostra a categoria sem transações e ela já tem alguma, a recusa da API abre o diálogo do cenário 11, em vez de só mostrar o erro. No caso contrário, em que a categoria já não tem nenhuma, "Excluir" a exclui na hora, com "Desfazer", como no cenário 6.

Casos-limite:

- A quantidade é a do momento em que o diálogo abre. A escolha vale para todas as transações que existirem na confirmação, inclusive as registradas depois em outra aba.
- A quantidade do diálogo soma todos os meses e todas as contas, e por isso pode ser maior que a da linha, que segue o "Mês".
- Passar para "Excluir as transações também" e voltar mantém o destino escolhido e tira a mensagem de erro do campo.
- Sair da página pelo "Voltar" do navegador fecha o diálogo sem enviar nada. Com o pedido já enviado, ele continua, e a mensagem do resultado aparece na página em que o usuário estiver.
- Não há tempo máximo de espera, nem na busca nem na confirmação, como na exclusão em massa das transações.
- Um nome longo quebra a linha no título e nas opções do destino. Destinos com o mesmo nome não se distinguem, como no formulário da transação.
- Um endereço salvo com a categoria excluída (`/transactions?categoryId=<id>`) mostra a lista de transações vazia, como hoje.

### Requisitos

- **FR-027**: "Excluir" DEVE ficar habilitado em todas as linhas, com a dica "Excluir". Numa categoria sem transações em nenhum mês, DEVE excluir na hora (FR-012 e FR-013); nas outras, DEVE levar ao diálogo do FR-029, e nada é excluído nem movido sem a confirmação dele.
- **FR-028**: Antes de abrir o diálogo, a página DEVE buscar a quantidade de transações da categoria, de todos os meses e sem os filtros da lista, e as outras categorias, em ordem de nome, com o andamento na linha como no FR-012. Se uma das buscas falhar, DEVE mostrar por 5 segundos, com "Fechar", "Não foi possível buscar as transações da categoria. Tente novamente.", sem abrir o diálogo. Mudar um filtro ou a ordenação, usar outra ação da página ("Recarregar", "Nova categoria", "Editar" ou "Excluir" de outra linha, ou "Desfazer"), uma recarga da lista iniciada depois do clique ou sair da página DEVE cancelar a busca, sem abrir o diálogo, como no FR-039 das [transações](../002-transacoes/spec.md). Uma recarga que já estava em andamento no clique NÃO DEVE cancelá-la ao terminar.
- **FR-029**: O diálogo DEVE mostrar o nome da categoria, a quantidade com separador de milhar ("1 transação" no singular), "Esta ação não pode ser desfeita." e as duas opções do cenário 11, com "Mover para outra categoria" marcada. O campo "Categoria de destino", obrigatório para mover, DEVE listar todas as categorias menos a excluída e começar vazio. Cada opção DEVE mostrar o seu aviso (cenários 12 e 13). Sem outra categoria, DEVE valer o cenário 14. O botão que confirma DEVE dizer o que faz: "Mover e excluir" ou "Excluir tudo".
- **FR-030**: O foco DEVE começar em "Cancelar". Confirmar sem o destino DEVE mostrar "Escolha uma categoria de destino" no campo, levar o foco a ele e não enviar nada. Durante a espera pela API, DEVE valer a regra do FR-010: um spinner no botão, e nem um segundo clique, nem "Cancelar", nem Esc, nem um clique fora têm efeito; as opções e o destino também não mudam. Enter numa das opções NÃO DEVE confirmar. Para leitores de tela, o grupo das opções DEVE se chamar "O que fazer com as transações", a quantidade e "Esta ação não pode ser desfeita." DEVEM ser lidas ao abrir, e a troca do aviso DEVE ser anunciada.
- **FR-031**: Depois de aceita, o diálogo DEVE fechar, a página DEVE recarregar a lista e mostrar por 3 segundos "Categoria excluída. Transações movidas para <destino>." ou "Categoria e transações excluídas.", sem "Desfazer", e o foco DEVE ir para "Recarregar", como na exclusão em massa das transações.
- **FR-032**: Numa falha ao confirmar, o diálogo DEVE continuar aberto com a escolha, pronto para tentar de novo, e a página DEVE mostrar a mensagem do FR-014; fechá-lo depois disso DEVE recarregar a lista e levar o foco a "Recarregar", porque a linha pode já não existir. Quando a API recusar porque a tela está desatualizada (400 ou 404), o diálogo DEVE fechar, a lista DEVE recarregar, o foco DEVE ir para "Recarregar" e a mensagem DEVE ser a da API (400) ou "A categoria já tinha sido excluída. Confira as transações." (404), por 5 segundos e com "Fechar". Um 404 na exclusão na hora, sem o diálogo, também DEVE recarregar a lista, com a mensagem do FR-014. Sem falha antes, "Cancelar", Esc e um clique fora DEVEM devolver o foco ao "Excluir" da linha.
- **FR-033**: Quando a API recusar (400) a exclusão na hora de uma categoria que a lista mostrava sem transações, a página DEVE seguir o FR-028 no lugar de mostrar o erro. Quando a busca do FR-028 não encontrar transações, a página DEVE excluir a categoria na hora (FR-013); se a API recusar também essa exclusão, DEVE valer o FR-014.
- **FR-034**: A página DEVE usar só o que a API já oferece, sem mudar o back: a escolha na exclusão (contrato 3.1.0) e o total da lista de transações.

### Critérios de sucesso

- **SC-013**: 100% das exclusões de uma categoria com transações passam pelo diálogo e por uma confirmação, e nenhuma transação é excluída ou movida sem a escolha do usuário.
- **SC-014**: Mover as transações e excluir a categoria leva quatro ações a partir da lista: "Excluir", abrir o campo, escolher o destino e "Mover e excluir".
- **SC-015**: Com 20.000 transações e 50 categorias, o diálogo abre em até 1 s depois do clique, no ambiente local de desenvolvimento, sem trazer da API a lista de transações.

### Fora de escopo

Mudar o back; excluir várias categorias de uma vez; mover só parte das transações; e avisar que os layouts de importação que tinham a categoria como padrão ficam sem ela, o que já acontece hoje ao excluir uma categoria sem transações.
