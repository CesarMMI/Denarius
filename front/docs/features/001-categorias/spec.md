# Gestão de categorias

## Objetivo

Quem organiza as finanças por categorias abre `/categories` pelo menu e vê cada categoria na sua cor, com a quantidade de transações e o saldo; busca, filtra e ordena a lista; cria, edita e exclui categorias; e vai da quantidade de uma categoria às transações dela. Excluir uma categoria sem transações tem "Desfazer". Excluir uma com transações pede uma escolha, sem volta: movê-las para outra categoria ou excluí-las junto.

A página consome a API de categorias ([contrato](../../../../back/docs/features/001-categorias/contracts/categories-api.yaml), [`back/docs/api.md`](../../../../back/docs/api.md)). A rolagem infinita, a seleção, a ordenação pelas colunas, os filtros à vista e o contador são os das listas do front ([005](../005-paginacao/spec.md)).

Os cenários, os requisitos e os critérios têm número fixo: os que faltam deixaram de valer (`plan.md`, "Alteração de 2026-12-27").

## Cenários

### Lista

- **1. Abrir**: ao escolher "Categorias" no menu, a página abre em `/categories`, com o item marcado como página atual. Cada linha mostra o nome num rótulo nas cores da categoria, a quantidade e o saldo em BRL (ex.: "R$ 1.842,55"), em ordem de nome A–Z; saldo negativo em vermelho.
- **2. Estados da lista**: carregando sem linhas mostra um indicador; sem categorias, "Nenhuma categoria encontrada."; com falha, "Não foi possível carregar as categorias.", e o "Recarregar" do cabeçalho busca de novo.
- **8. Mês**: sem mês escolhido, quantidade e saldo somam todo o período, e o campo "Mês" mostra "Todos os meses". Escolhido um mês (visão dos meses do ano), o campo mostra "MM/aaaa", e a lista traz a quantidade e o saldo só daquele mês, com as categorias sem transações nele zeradas. "Limpar mês" volta aos totais. Escolher de novo o mesmo mês não refaz a consulta. Escolher um dia na visão de dias (botão do ano) aplica o mês daquele dia.
- **9. Buscar, filtrar, ordenar**: "Nome" recarrega a lista após 300 ms de pausa ou ao sair do campo; "Transações no período" ("Todas", "Com transações", "Sem transações") e "Mês" recarregam na hora; cada filtro preenchido tem o seu botão de limpar ("Limpar nome", "Limpar transações no período", "Limpar mês"). Terminar a digitação com o texto já aplicado não refaz a consulta. Clicar em "Nome", "Transações" ou "Saldo", no cabeçalho da tabela, ordena por essa coluna, e clicar de novo inverte a ordem (FR-026).
- **10. Ir às transações**: a quantidade de cada categoria é um link para `/transactions?categoryId=<id>` ([002](../002-transacoes/spec.md)), com `&month=YYYY-MM` quando há um mês escolhido.

### Criar e editar

- **3. Criar**: "Nova categoria" abre o diálogo com "Nome" vazio, contador "0/100" e a primeira cor da paleta marcada. Com nome e cor (da paleta ou "Cor personalizada"), "Salvar" cria a categoria, mostra "Categoria criada." e atualiza a lista. Sem nome, ou com um nome só de espaços, o diálogo continua aberto, nada é enviado e o campo mostra "Informe um nome".
- **4. Editar**: "Editar" abre "Editar categoria" com nome e cor atuais (a cor marcada na paleta, se fizer parte dela); "Salvar" mostra "Categoria salva." e atualiza a lista. "Cancelar" ou fechar o diálogo não envia nada nem mostra mensagem.
- **5. Salvar com recusa**: se a API recusa ou não responde por uma falha, o diálogo continua aberto com o que foi digitado, aparece a mensagem da API (ou "Não foi possível salvar a categoria.") com "Fechar", e a lista não recarrega. O foco volta para onde estava: quem salvou com Enter no nome continua a digitar dali.
- **20. Resposta demorada**: depois de "Salvar", o nome e as cores ficam desabilitados, com o que foi enviado à vista, até a API responder. Tab não leva à página de trás.
- **23. Fechar com algo mudado**: com o nome digitado ou a cor trocada, Esc ou um clique fora do diálogo pergunta "Fechar sem salvar?", com "Continuar editando" e "Descartar". Continuar volta ao campo em que a pessoa estava, com tudo como estava; "Descartar" fecha o diálogo sem enviar nada. Sem nenhuma mudança, o diálogo fecha na hora, e "Cancelar" nunca pergunta.
- **24. "Voltar" do navegador com algo mudado**: a mesma pergunta aparece antes de sair. Continuar deixa a pessoa na página, com o diálogo aberto; "Descartar" fecha o diálogo e leva à página anterior. Fechar ou recarregar a aba usa o aviso do próprio navegador.

### Excluir

- **6. Excluir sem transações**: "Excluir" numa categoria sem transações em nenhum mês a exclui na hora, sem confirmação, atualiza a lista e mostra `Categoria "Pets" excluída.` por 5 s com "Desfazer". "Desfazer" cria de novo uma categoria com o mesmo nome e a mesma cor, mostra `Categoria "Pets" restaurada.` e atualiza a lista.
- **11. Excluir com transações**: "Excluir" numa categoria com transações, de qualquer mês, mostra o andamento na linha e abre o diálogo "Excluir a categoria Lazer?". Ele diz "Esta categoria tem 1.234 transações, somando todos os meses." e "Esta ação não pode ser desfeita.", e oferece "Mover para outra categoria", já marcada, com o campo "Categoria de destino" vazio, e "Excluir as transações também".
- **12. Mover**: com o destino escolhido, "Mover e excluir" passa todas as transações para ele e exclui a categoria. Enquanto "Mover para outra categoria" está marcada, o diálogo avisa "Os gastos por categoria dos relatórios mudam, também os de meses passados.". O diálogo fecha, a página mostra "Categoria excluída. Transações movidas para Mercado." e a lista recarrega, com as transações já somadas em "Mercado". Sem destino, o campo mostra "Escolha uma categoria de destino", e nada é enviado.
- **13. Excluir junto**: marcar "Excluir as transações também" tira o campo do destino e mostra o aviso "Os saldos das contas e os relatórios mudam, também os de meses passados.". "Excluir tudo" exclui a categoria e as transações, e a página mostra "Categoria e transações excluídas.".
- **14. Sem para onde mover**: na única categoria cadastrada, o diálogo diz "Não há outra categoria para onde mover as transações." e oferece só excluir tudo, com o mesmo aviso.
- **15. Desistir**: "Cancelar", Esc ou um clique fora fecham o diálogo sem enviar nada, e a linha volta ao normal.
- **16. Falha antes do diálogo**: se a quantidade ou as outras categorias não puderem ser buscadas, a página mostra "Não foi possível buscar as transações da categoria. Tente novamente." com "Fechar". O diálogo não abre, e nada é excluído.
- **17. Falha ao confirmar**: sem resposta da API, ou com um erro dela, o diálogo continua aberto, com a escolha feita e o foco no botão que confirma, e a página mostra a mensagem da API ou "Não foi possível excluir a categoria.". Como a exclusão pode ter acontecido sem a resposta chegar, "Cancelar" depois disso recarrega a lista.
- **18. Tela desatualizada ao confirmar**: se o destino foi excluído em outra aba, o diálogo fecha, a página mostra "Categoria de destino não encontrada. Nada foi excluído nem movido." e a lista recarrega. Se foi a própria categoria, a mensagem é "A categoria já tinha sido excluída. Confira as transações.".
- **19. Lista desatualizada**: se a lista mostra a categoria sem transações e ela já tem alguma, a recusa da API abre o diálogo do cenário 11, em vez de só mostrar o erro. No caso contrário, em que a categoria já não tem nenhuma, "Excluir" a exclui na hora, com "Desfazer", como no cenário 6.
- **21. Falha ao desfazer**: sem resposta da API, ou com um erro dela, a página mostra `Não foi possível restaurar a categoria "Pets".` com "Tentar de novo", por 10 s. "Tentar de novo" envia os mesmos dados e, se falhar outra vez, a mensagem volta. Quando a API recusa, a frase vem com o motivo dela e com "Fechar", porque repetir daria a mesma recusa.
- **22. Fechar uma mensagem com o diálogo aberto**: depois de uma falha ao confirmar, ou ao salvar, clicar em "Fechar" tira só a mensagem: o foco continua onde estava no diálogo, e o Tab segue dentro dele.

### Casos-limite

**Lista**

- Nomes e mensagens da API são exibidos como texto: `<b>teste</b>` aparece literalmente no rótulo.
- O rótulo usa tons claro e escuro da cor da categoria (trocados no tema escuro), então o tom exibido não é exatamente a cor escolhida.
- Com muitas categorias, só as linhas rolam, dentro do cartão, e o cabeçalho da página e os filtros continuam à vista. Um nome muito longo alarga a coluna "Nome", e o cartão rola na horizontal.
- Duas categorias com o mesmo nome e a mesma cor são permitidas e só se distinguem pela quantidade e pelo saldo. A quantidade aparece sem separador de milhar ("1234"); só o saldo tem formato pt-BR. A quantidade "0" continua sendo link e abre as transações com a lista vazia.
- A busca por nome não diferencia maiúsculas de minúsculas; "MERCADO" e "mer" encontram "Mercado". Uma busca só com espaços equivale a não buscar. Busca ou filtros sem resultado mostram "Nenhuma categoria encontrada.", e não um erro.
- Ao recarregar (por "Recarregar", salvar, excluir ou desfazer), as linhas atuais ficam visíveis, sem indicador, até a nova lista chegar; já uma mudança de filtro ou de ordenação troca as linhas pelo indicador.
- Os filtros, o mês e a ordenação ficam no endereço, menos o "Nome" ([007](../007-navegacao/spec.md), FR-003 a FR-007): "Voltar" e recarregar a página os devolvem, e escolher "Categorias" no menu começa sem eles. O padrão é nenhum filtro e a ordem por "Nome", de A a Z.
- Só uma mensagem aparece por vez; uma nova substitui a anterior, e uma exclusão cuja mensagem foi substituída, a de "Desfazer" ou a de "Tentar de novo", não pode mais ser desfeita. O nome na mensagem diz qual item a ação ainda alcança, a não ser que os dois tenham o mesmo nome, ou os mesmos 39 primeiros caracteres.
- Acessibilidade, a do Material (foco preso no diálogo e devolvido ao botão; mensagens anunciadas sem mover o foco). Pontos fracos, trabalho futuro de uma feature própria (junto com os da [002](../002-transacoes/spec.md)): link da quantidade anunciado só pelo número, foco perdido depois de excluir na hora, "Desfazer" com 5 s e "Tentar de novo" com 10 s, fixos, #F6BF26 e #C0CA33 com cerca de 1,7:1 de contraste no diálogo, e estados da lista não anunciados.

**Criar e editar**

- O "Nome" para em 100 caracteres, contando espaços ("100/100"). Um nome só com espaços conta como vazio (FR-008). A API remove os espaços das pontas, e a lista mostra o nome como ela o salvou.
- "Salvar" não tem tempo máximo de espera. Se a resposta nunca chega, resta sair da página pelo "Voltar" do navegador, que fecha o diálogo e perde o que foi digitado.
- A paleta padrão (11 cores, a primeira é a inicial: #F4511E, #F6BF26, #43A047, #8E24AA, #1E88E5, #D81B60, #00897B, #FB8C00, #C0CA33, #78909C, #E53935) vem com a aplicação e já está no diálogo quando ele abre: não há o que carregar nem o que falhar.
- Uma categoria com cor fora da paleta abre na edição sem cor da paleta marcada, com a cor dela na "Cor personalizada".
- Com uma lista de opções ou um calendário aberto dentro do diálogo, Esc e o clique fora fecham só a lista ou o calendário, sem perguntar.
- Repetir Esc ou o clique fora nunca descarta: a segunda vez só fecha a pergunta "Fechar sem salvar?".
- Se a pergunta veio de Esc ou de um clique fora e a pessoa usa "Voltar", ela dá lugar à da saída, e continua uma só: "Descartar" fecha o diálogo e sai.
- "Voltar" para a mesma página com outro endereço (de Transações para Transações filtrada por uma categoria) não sai dela: o diálogo continua aberto, sem pergunta, e a lista atrás dele passa a mostrar o que o endereço diz ([007](../007-navegacao/spec.md), FR-005).
- "Voltar" mais de uma vez com a pergunta aberta, o "Voltar" para uma página de fora do app e o que a barra de endereços e a aba mostram enquanto isso seguem o que a [006](../006-importacao-de-transacoes/spec.md) diz em "Saída".
- O mesmo valor escrito de outro jeito ("186.42" no lugar de "186,42", um espaço a mais) conta como mudança, e uma escolha que a página esvaziou, porque a conta ou a categoria não existe mais, também: a pergunta aparece a mais, e nada se perde.

**Excluir**

- "Desfazer" cria uma categoria com outra identidade e data de criação (a API não restaura). Como ele só existe na exclusão de uma categoria sem transações, nenhuma transação é afetada.
- "Sem resposta" é a conexão que falha. Se a API aceita o pedido e nunca responde, a barra de progresso continua, sem tempo máximo de espera, como nas outras ações.
- Se a API restaurou e só a resposta se perdeu, "Tentar de novo" cria outra categoria igual. As duas aparecem na lista, e a que sobra pode ser excluída. É o que já acontece com um segundo "Salvar" nessa situação.
- A quantidade do diálogo é a do momento em que ele abre. A escolha vale para todas as transações que existirem na confirmação, inclusive as registradas depois em outra aba.
- A quantidade do diálogo soma todos os meses e todas as contas, e por isso pode ser maior que a da linha, que segue o "Mês".
- Passar para "Excluir as transações também" e voltar mantém o destino escolhido e tira a mensagem de erro do campo.
- O "Voltar" do navegador fecha o diálogo sem enviar nada, também quando só troca os filtros da mesma página ([007](../007-navegacao/spec.md)). Com o pedido já enviado, ele continua, e a mensagem do resultado aparece na página em que o usuário estiver.
- Não há tempo máximo de espera, nem na busca nem na confirmação, como na exclusão em massa das transações.
- Um nome longo quebra a linha no título e nas opções do destino. Destinos com o mesmo nome não se distinguem, como no formulário da transação.
- Um endereço salvo com a categoria excluída (`/transactions?categoryId=<id>`) mostra a lista de transações vazia.

## Requisitos

### Página e lista

- **FR-001**: A aplicação DEVE oferecer a página de categorias em `/categories`, com o título visível "Categorias" no cabeçalho da página e o item "Categorias" no menu, entre "Importação" e "Contas", marcado como página atual enquanto ela está aberta; a página DEVE ser carregada só quando aberta.
- **FR-002**: A página DEVE listar as categorias na ordem em que a API as devolve, numa tabela com as colunas "Nome", "Transações" e "Saldo" e as ações de cada linha.
- **FR-026**: A lista de categorias DEVE seguir a rolagem infinita, a seleção, a ordenação por coluna, os filtros à vista, o cabeçalho fixo e o contador da [005](../005-paginacao/spec.md) (FR-014 a FR-030). As colunas ordenáveis são "Nome" (o padrão, de A a Z), "Transações" e "Saldo"; o contador conta "categorias" ("1 categoria"); e o checkbox de cada linha se chama "Selecionar <nome>".
- **FR-003**: O nome de cada categoria DEVE aparecer num rótulo com um tom claro e um tom escuro da cor da categoria, trocados no tema escuro, com contraste de pelo menos 7:1 entre texto e fundo, qualquer que seja a cor.
- **FR-004**: A coluna "Transações" DEVE mostrar a quantidade de transações da categoria no período (o mês escolhido ou, sem mês, todo o período) como um link para a página de transações filtrada pela categoria e pelo mesmo período: `/transactions?categoryId=<id>`, com `&month=YYYY-MM` quando há mês escolhido ([002](../002-transacoes/spec.md)).
- **FR-005**: A coluna "Saldo" DEVE mostrar o saldo da categoria no mesmo período, em BRL com formatação pt-BR, em vermelho quando negativo.
- **FR-006**: A tabela DEVE mostrar, no lugar das linhas, um indicador de carregamento enquanto a lista carrega sem linhas a mostrar, "Nenhuma categoria encontrada." quando a lista vem vazia e "Não foi possível carregar as categorias." quando ela falha; o botão "Recarregar" do cabeçalho DEVE buscar a lista de novo, com os filtros e a ordenação em uso.
- **FR-020**: Os botões só com ícone da página DEVEM ter um nome acessível: "Recarregar", "Editar" e "Excluir", que também aparecem como dica, e "Limpar nome", "Limpar transações no período" e "Limpar mês", sem dica. No diálogo de criação e edição, as cores DEVEM ficar num grupo chamado "Cor", cada cor da paleta DEVE se identificar pelo seu código hexadecimal e informar se está escolhida, também para tecnologias assistivas, e o seletor livre DEVE se chamar "Cor personalizada". Os nomes acessíveis do calendário do campo "Mês" DEVEM estar em português (por exemplo, "Abrir calendário"), em todos os calendários da aplicação.
- **FR-021**: Os nomes das categorias e as mensagens vindas da API DEVEM ser exibidos como texto, nunca interpretados.
- **FR-022**: A página DEVE usar só o que a API de categorias oferece. A API é a autoridade sobre a validação do nome e da cor, a recusa de excluir uma categoria com transações sem dizer o que fazer com elas, a regra da busca por nome (FR-017) e o cálculo da quantidade e do saldo.

### Filtros

- **FR-016**: Os filtros DEVEM ser "Nome" (parte do nome), "Transações no período" ("Todas", "Com transações" ou "Sem transações") e "Mês" (mostrado como MM/aaaa, "Todos os meses" quando vazio, escolhido na visão dos meses do ano); cada filtro preenchido DEVE oferecer um botão para limpá-lo, e filtros vazios NÃO DEVEM ser aplicados. No "Mês", escolher um dia na visão de dias, aberta pelo botão do ano, DEVE aplicar o mês daquele dia, com o "Limpar mês" à vista, e o campo e a lista DEVEM sempre concordar; um dia do mês já aplicado não muda nada (FR-023).
- **FR-017**: Cada mudança de filtro DEVE recarregar a lista com todos os filtros combinados, filtrada pela API; a busca por nome DEVE esperar uma pausa de 300 ms na digitação, ou a saída do campo, antes de recarregar, e DEVE encontrar os nomes que contêm o texto sem diferenciar maiúsculas de minúsculas nem acentos ("educacao" encontra "Educação"), como a busca por descrição das transações. A página envia o texto como foi digitado; a regra é da API.
- **FR-018**: Com um mês escolhido, a quantidade, o saldo, o filtro "Transações no período" e a ordenação por quantidade ou por saldo DEVEM considerar só as transações daquele mês do calendário.
- **FR-023**: Escolher de novo o mesmo mês NÃO DEVE refazer a consulta, e a lista DEVE ficar como está; o "Nome" também NÃO DEVE refazer a consulta quando o texto aplicado não mudou.

### Criar e editar

- **FR-007**: O cabeçalho DEVE oferecer "Nova categoria", que abre o diálogo "Nova categoria", e cada linha DEVE oferecer "Editar", que abre o diálogo "Editar categoria" com o nome e a cor da categoria.
- **FR-008**: O diálogo DEVE ter o campo "Nome", obrigatório e limitado a 100 caracteres, com um contador "N/100"; salvar com o nome vazio ou só com espaços, inclusive o não separável, DEVE mostrar "Informe um nome", manter o diálogo aberto e não enviar nada. A mensagem DEVE aparecer no campo, e só depois de a pessoa passar por ele ou tentar salvar.
- **FR-009**: O diálogo DEVE oferecer as cores da paleta padrão, com a escolhida marcada, e uma "Cor personalizada" livre. A paleta DEVE estar completa desde a abertura do diálogo, e uma categoria nova DEVE começar com a primeira cor dela. A cor escolhida só DEVE mudar por ação do usuário. A marca DEVE seguir a cor atual, também quando a pessoa chega a uma cor da paleta pela "Cor personalizada".
- **FR-010**: "Salvar" DEVE enviar o nome e a cor à API, criando ou atualizando a categoria, e o diálogo DEVE continuar aberto até a resposta. Durante a espera, "Salvar" DEVE mostrar um spinner, os campos DEVEM ficar desabilitados, com os valores à vista, e nem um segundo "Salvar", nem "Cancelar", nem Esc, nem um clique fora DEVEM ter efeito; o foco do teclado NÃO DEVE passar à página de trás. Assim, nenhuma mudança é aceita depois do envio, e nenhuma resposta chega com o diálogo já fechado, a não ser pelo "Voltar" do navegador que sai da página, que fecha o diálogo sem cancelar o pedido. Quando a API aceita, o diálogo fecha; numa recusa ou falha, DEVE continuar aberto com o que foi digitado, habilitar os campos, devolver o foco para onde estava ao salvar, se a pessoa não o levou a outro controle, e mostrar a mensagem de erro (FR-014). "Cancelar", ou fechar o diálogo sem um "Salvar" em andamento, NÃO DEVE enviar nada. A mesma regra vale para as transações e as contas.
- **FR-043**: Com algo mudado no diálogo, Esc, um clique fora dele e o "Voltar" ou o "Avançar" do navegador que sai da página DEVEM pedir confirmação: "Fechar sem salvar?", com "Continuar editando", onde o foco começa, e "Descartar". "Continuar editando", Esc ou um clique fora da pergunta DEVEM voltar ao diálogo como estava, com o foco onde estava, e as páginas anterior e seguinte DEVEM continuar as mesmas. "Descartar" DEVE fechar o diálogo sem enviar nada e, no "Voltar" ou no "Avançar", levar à página escolhida. Fechar ou recarregar a aba DEVE acionar o aviso do navegador. A comparação é com os valores da abertura: sem diferença, ou com as mudanças desfeitas à mão, o diálogo DEVE fechar sem perguntar. "Cancelar" NÃO DEVE perguntar. Com um "Salvar" em andamento, vale o FR-010, e só fechar ou recarregar a aba avisa. A mesma regra vale para as contas, as transações e os layouts de importação.
- **FR-011**: Depois de uma criação ou edição aceita, a página DEVE mostrar "Categoria criada." ou "Categoria salva." por 3 segundos e recarregar a lista.
- **FR-014**: Quando a API recusar ou falhar ao criar, editar ou excluir, a página DEVE mostrar por 5 segundos, com a ação "Fechar", a mensagem de erro da API ou, sem ela, "Não foi possível salvar a categoria." (criar e editar) ou "Não foi possível excluir a categoria." (excluir), sem recarregar a lista. A exclusão tem duas exceções: a categoria que já não existe (FR-032) e a que tem transações sem a lista saber (FR-033). O "Desfazer" segue o FR-040.
- **FR-041**: Um clique do mouse numa mensagem, no botão ou no texto, NÃO DEVE tirar o foco do teclado de onde está. Vale para as mensagens de toda a aplicação, com ou sem um diálogo aberto.

### Excluir

- **FR-027**: Cada linha DEVE oferecer "Excluir", habilitado, tenha a categoria transações ou não, e com a dica "Excluir". Numa categoria sem transações em nenhum mês, DEVE excluir na hora (FR-012 e FR-013); nas outras, DEVE levar ao diálogo do FR-029, e nada é excluído nem movido sem a confirmação dele.
- **FR-012**: A exclusão na hora NÃO DEVE pedir confirmação. Do clique até a categoria sair da lista ou até a recusa, um novo clique no "Excluir" da mesma linha NÃO DEVE enviar outro pedido, e a página DEVE mostrar que a exclusão está em andamento.
- **FR-013**: Depois de uma exclusão na hora aceita, a página DEVE recarregar a lista e mostrar `Categoria "<nome>" excluída.` por 5 segundos, com a ação "Desfazer"; "Desfazer" DEVE criar de novo uma categoria com o mesmo nome e a mesma cor, mostrar `Categoria "<nome>" restaurada.` por 3 segundos e recarregar a lista. Durante a restauração, a página DEVE mostrar que ela está em andamento.
- **FR-040**: Quando "Desfazer" ficar sem resposta, ou a API responder com um erro dela (5xx), a página DEVE mostrar `Não foi possível restaurar a categoria "<nome>".` por 10 segundos, com a ação "Tentar de novo", que DEVE enviar de novo os mesmos dados, quantas vezes for preciso; cada tentativa segue o FR-013 ou este requisito. Quando a API recusar, a página DEVE mostrar por 5 segundos, com "Fechar", a mesma frase seguida do motivo dela, se houver. Em nenhum dos casos a lista recarrega. A mesma regra vale para as contas, as transações e os layouts de importação.
- **FR-042**: As mensagens de uma exclusão que se pode desfazer, da restauração e da falha dela DEVEM dizer entre aspas o nome do item, ou a descrição, no caso de uma transação. Com mais de 40 caracteres, o nome DEVE aparecer cortado, com reticências, em 40 ao todo. A mesma regra vale para as contas, as transações e os layouts de importação. As mensagens depois do diálogo da exclusão (FR-031) não mudam, porque ele já disse o nome.
- **FR-028**: Antes de abrir o diálogo, a página DEVE buscar a quantidade de transações da categoria, de todos os meses e sem os filtros da lista, e as outras categorias, em ordem de nome, com o andamento na linha como no FR-012. Se uma das buscas falhar, DEVE mostrar por 5 segundos, com "Fechar", "Não foi possível buscar as transações da categoria. Tente novamente.", sem abrir o diálogo. Mudar um filtro ou a ordenação, usar outra ação da página ("Recarregar", "Nova categoria", "Editar" ou "Excluir" de outra linha, ou "Desfazer"), uma recarga da lista iniciada depois do clique ou sair da página DEVE cancelar a busca, sem abrir o diálogo, como no FR-039 das [transações](../002-transacoes/spec.md). Uma recarga que já estava em andamento no clique NÃO DEVE cancelá-la ao terminar.
- **FR-029**: O diálogo DEVE mostrar o nome da categoria, a quantidade com separador de milhar ("1 transação" no singular), "Esta ação não pode ser desfeita." e as duas opções do cenário 11, com "Mover para outra categoria" marcada. O campo "Categoria de destino", obrigatório para mover, DEVE listar todas as categorias menos a excluída e começar vazio. Cada opção DEVE mostrar o seu aviso (cenários 12 e 13). Sem outra categoria, DEVE valer o cenário 14. O botão que confirma DEVE dizer o que faz: "Mover e excluir" ou "Excluir tudo".
- **FR-030**: O foco DEVE começar em "Cancelar". Confirmar sem o destino DEVE mostrar "Escolha uma categoria de destino" no campo, levar o foco a ele e não enviar nada. Durante a espera pela API, o botão DEVE mostrar um spinner, e nem uma segunda confirmação, pelo mouse ou pelo teclado, nem "Cancelar", nem Esc, nem um clique fora têm efeito; as opções e o destino também não mudam. Nesse tempo, o foco do teclado NÃO DEVE passar à página de trás: ele DEVE ficar no botão que confirma, ou no próprio diálogo se a pessoa clicar em outro ponto, e continuar ali se a exclusão falhar com o diálogo aberto (FR-032). Enter numa das opções NÃO DEVE confirmar. Para leitores de tela, o grupo das opções DEVE se chamar "O que fazer com as transações", a quantidade e "Esta ação não pode ser desfeita." DEVEM ser lidas ao abrir, e a troca do aviso DEVE ser anunciada.
- **FR-031**: Depois de aceita, o diálogo DEVE fechar, a página DEVE recarregar a lista e mostrar por 3 segundos "Categoria excluída. Transações movidas para <destino>." ou "Categoria e transações excluídas.", sem "Desfazer", e o foco DEVE ir para "Recarregar", como na exclusão em massa das transações.
- **FR-032**: Numa falha ao confirmar, o diálogo DEVE continuar aberto com a escolha, pronto para tentar de novo, e a página DEVE mostrar a mensagem do FR-014; fechá-lo depois disso DEVE recarregar a lista e levar o foco a "Recarregar", porque a linha pode já não existir. Quando a API recusar porque a tela está desatualizada (400 ou 404), o diálogo DEVE fechar, a lista DEVE recarregar, o foco DEVE ir para "Recarregar" e a mensagem DEVE ser a da API seguida de "Nada foi excluído nem movido." (400; sem o motivo, só a frase do FR-014), porque o motivo fala só do destino, ou "A categoria já tinha sido excluída. Confira as transações." (404), por 5 segundos e com "Fechar". Um 404 na exclusão na hora, sem o diálogo, também DEVE recarregar a lista, com a mensagem do FR-014. Sem falha antes, "Cancelar", Esc e um clique fora DEVEM devolver o foco ao "Excluir" da linha.
- **FR-033**: Quando a API recusar (400) a exclusão na hora de uma categoria que a lista mostrava sem transações, a página DEVE seguir o FR-028 no lugar de mostrar o erro. Quando a busca do FR-028 não encontrar transações, a página DEVE excluir a categoria na hora (FR-013); se a API recusar também essa exclusão, DEVE valer o FR-014.
- **FR-034**: Na exclusão com transações, a página DEVE usar só o que a API oferece: a escolha, que vai no próprio pedido de exclusão, e o total da lista de transações.

## Fluxo e estados

Página `/categories`, com identidade visual em [`docs/design.md`](../../design.md): cabeçalho com "Recarregar" e "Nova categoria"; filtros, sempre à vista; tabela com o checkbox de cada linha, "Nome" (rótulo colorido), "Transações" (link), "Saldo" e as ações "Editar" e "Excluir"; e, abaixo dela, o contador. O diálogo de criação e edição tem "Nome" com contador, a paleta de cores, a "Cor personalizada", "Cancelar" e "Salvar"; o da exclusão com transações está nos cenários 11 a 18. O alvo são navegadores desktop, nos temas claro e escuro do sistema. Quem pode gerenciar as categorias (usuários, permissões) está fora da aplicação.

## Critérios de sucesso

- **SC-001**: A partir de qualquer página, o usuário chega à lista de categorias com um clique no menu, e 100% das categorias que a API devolve aparecem com nome, quantidade de transações e saldo.
- **SC-002**: Criar uma categoria leva três ações a partir da lista ("Nova categoria", digitar o nome e "Salvar"), porque a cor já vem escolhida.
- **SC-004**: Uma exclusão na hora feita por engano pode ser desfeita com uma ação, em até 5 segundos, enquanto a mensagem dela está à vista, e a categoria volta com o mesmo nome e a mesma cor.
- **SC-005**: 100% dos nomes de categoria, em qualquer cor, inclusive preto e branco, têm contraste de pelo menos 7:1 entre o texto e o fundo, nos temas claro e escuro.
- **SC-006**: Cada mudança de filtro ou de ordenação gera uma única nova consulta da lista, mais as dos lotes que uma janela alta pede para se preencher (SC-006 da [005](../005-paginacao/spec.md)); digitar na busca por nome gera no máximo uma consulta por pausa de 300 ms na digitação; e escolher de novo o mesmo mês, ou terminar a digitação com o texto já aplicado, não gera nenhuma.
- **SC-007**: 100% das falhas ao carregar a lista, salvar, excluir ou desfazer terminam numa mensagem ao usuário; nenhuma passa em silêncio.
- **SC-008**: O usuário chega às transações de qualquer categoria da lista com um clique.
- **SC-009**: A página de categorias só é baixada quando o usuário a abre, e abrir o diálogo de criar ou de editar não faz nenhuma requisição. A regra do diálogo vale também para o das contas.
- **SC-012**: Abrir a página traz da API no máximo 50 categorias, qualquer que seja a quantidade, mais os lotes que uma janela alta pede para se preencher.
- **SC-013**: 100% das exclusões de uma categoria com transações passam pelo diálogo e por uma confirmação, e nenhuma transação é excluída ou movida sem a escolha do usuário.
- **SC-014**: Mover as transações e excluir a categoria leva quatro ações a partir da lista: "Excluir", abrir o campo, escolher o destino e "Mover e excluir".
- **SC-015**: Com 20.000 transações e 50 categorias, o diálogo da exclusão abre em até 1 s depois do clique, no ambiente local de desenvolvimento, sem trazer da API a lista de transações.
- **SC-016**: Em 100% das vezes, Esc, um clique fora, o "Voltar", o "Avançar" e fechar a aba só perdem o que foi mudado num diálogo depois de uma confirmação, fora o "Voltar" com um "Salvar" em andamento (FR-010), e um diálogo sem mudanças continua a fechar com uma ação.

Fora o SC-015 e o SC-008 da [005](../005-paginacao/spec.md), não há meta de tempo (uso pessoal, dezenas de categorias): SC-006, SC-009 e SC-012 ocupam esse lugar.

## Fora de escopo

O back; um nome para cada cor da paleta (hoje, o código hexadecimal); os pontos fracos de acessibilidade dos Casos-limite; levar o foco ao "Nome" quando "Salvar" para nele; permissões e usuários; excluir várias categorias de uma vez; mover só parte das transações; e avisar que os layouts de importação que tinham a categoria como padrão ficam sem ela.
