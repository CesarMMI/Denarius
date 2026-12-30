# Gestão de transações

## Objetivo

A página `/transactions`, também a página inicial, lista as transações do usuário e permite registrar, corrigir, excluir (uma, com "Desfazer", ou várias de uma vez), filtrar e ordenar, para conferir de onde veio e para onde foi o dinheiro. Consome as APIs de transações, de categorias e de contas ([`back/docs/api.md`](../../../../back/docs/api.md); contratos em [`002-transacoes`](../../../../back/docs/features/002-transacoes/contracts/), [`001-categorias`](../../../../back/docs/features/001-categorias/contracts/) e [`004-contas`](../../../../back/docs/features/004-contas/contracts/)).

Três partes da página têm as regras em outra spec: a conta de cada transação, na [004](../004-contas/spec.md) (cenários 10 a 14, FR-009 a FR-014 e FR-017); a rolagem infinita, a seleção, a ordenação pelas colunas, os filtros à vista e o contador, na [005](../005-paginacao/spec.md); e o "Importar" do cabeçalho, na [006](../006-importacao-de-transacoes/spec.md). E uma regra que vale para outras telas está só aqui: a tela aberta se atualiza quando termina uma mudança pedida em outra (FR-048 a FR-052).

Os cenários, os requisitos e os critérios têm número fixo: os que faltam deixaram de valer (`plan.md`, "Alteração de 2026-12-27").

## Cenários

### Lista

- **1. Abrir**: ao abrir a aplicação ou escolher "Transações" no menu, a lista abre, com o item marcado como página atual.
- **2. Linhas**: cada linha mostra data (dd/mm/aaaa), descrição, categoria e conta, cada uma numa etiqueta na cor dela, e valor em reais, das mais recentes para as mais antigas. Saída aparece negativa, na cor do texto ("-R$ 186,42"); entrada, em verde e negrito ("R$ 8.600,00").
- **3. Mesma data**: transações vizinhas com a mesma data não têm divisória entre elas, em qualquer ordenação; a divisória só separa datas diferentes.
- **4. Estados da lista**: enquanto a lista não chega, um indicador de carregamento ocupa o lugar das linhas. Sem transações: "Nenhuma transação encontrada.". Se as transações, as categorias ou as contas falham: "Não foi possível carregar as transações.", e "Recarregar" busca as três de novo.
- **5. Rolagem**: com mais transações do que cabem na janela, só a lista rola; o cabeçalho e os filtros continuam à vista.
- **37. Outro fuso**: com o computador em São Paulo, em UTC ou em Tóquio, uma transação de 24/09/2026 aparece como 24/09/2026 na lista e em "Editar transação", e salvá-la sem mexer na data a mantém nesse dia.

### Registrar e corrigir

- **6. Registrar**: "Nova transação" abre o diálogo com "Saída", valor vazio, data de hoje, a primeira categoria, a conta do filtro em uso (ou, sem ele, a primeira) e a descrição vazia. Salvar "Saída", "12,50" e "  Pão  " registra -12,50 com a descrição "Pão" e mostra "Transação criada."; "Entrada", "8600" e "Salário" registra 8.600,00.
- **7. Corrigir**: "Editar" abre "Editar transação" com tipo, valor sem sinal ("186,42"), data, categoria, conta e descrição; salvar mostra "Transação salva.".
- **8. Campo inválido**: valor vazio ou inválido (letras, sinal, mais de duas casas, zero, mais de 13 algarismos inteiros) mostra "Informe um valor válido"; sem data válida, "Informe uma data válida"; sem categoria, "Escolha uma categoria". O diálogo continua aberto.
- **9. Data digitada**: vale como dia/mês/ano: "5/9/2026" e "05/09/2026" são 5 de setembro; "2026-09-24" e "31/02/2026" são recusadas.
- **34. Sem descrição**: "Salvar" com a descrição vazia ou só com espaços não envia nada, mantém o diálogo aberto e mostra "Informe uma descrição" no campo. Digitada a descrição, o erro sai, e "Salvar" registra.
- **35. Apagar a descrição**: em "Editar transação", apagar a descrição e salvar é recusado do mesmo jeito; "Cancelar" deixa a transação como estava.
- **10. Desistir**: "Cancelar" ou fechar o diálogo, sem "Salvar" em andamento, não salva nada nem mostra mensagem. Com algo mudado, Esc, um clique fora e o "Voltar" do navegador perguntam antes "Fechar sem salvar?" ([001](../001-categorias/spec.md), FR-043).
- **11. Recusa da API**: com a API recusando (por exemplo, "O valor da transação não pode ser zero."), o diálogo continua aberto com o que foi digitado e o foco onde estava, a mensagem aparece com "Fechar" e a lista não recarrega; sem motivo informado, "Não foi possível salvar a transação.".
- **44. Categoria ou conta que não existe mais**: com "Nova transação" aberta e "Aulas" escolhida, a categoria é excluída em outra aba. "Salvar" mostra "Categoria não encontrada.", e a página se recarrega atrás do diálogo; em seguida, "Aulas" sai das opções, e o campo "Categoria" fica vazio, com "Escolha uma categoria". O resto do que foi digitado continua. Com outra categoria escolhida, "Salvar" registra a transação. É igual com a conta, e ao editar.
- **12. Sem categorias**: com as categorias em falha, "Nova transação" não abre o diálogo e mostra "Não foi possível carregar as categorias. Tente novamente.". Sem nenhuma categoria cadastrada, não abre o diálogo e mostra "Cadastre uma categoria antes de registrar uma transação." com a ação "Ver categorias"; até a primeira carga das categorias terminar, o botão fica desabilitado.
- **13. Fora dos filtros**: com a lista filtrada por um mês passado, criar uma transação de hoje mostra "Transação criada, mas ela não aparece com os filtros em uso.", sem mudar os filtros.

### Excluir uma

- **14. Excluir e desfazer**: "Excluir" exclui na hora, sem confirmação, recarrega a lista e mostra `Transação "Feira" excluída.` com "Desfazer" por 10 segundos; "Desfazer" registra de novo a transação (mesmos data, valor, categoria, conta e descrição) e mostra `Transação "Feira" restaurada.`.
- **43. Falha ao desfazer**: sem resposta da API, ou com um erro dela, aparece `Não foi possível restaurar a transação "Feira".` com "Tentar de novo" por 10 segundos, que registra de novo com os mesmos dados. Numa recusa, a mesma frase vem com o motivo, como "Categoria não encontrada.", e com "Fechar".
- **15. Falha**: se a exclusão falha (por exemplo, "Transação não encontrada."), aparece a mensagem da API ou "Não foi possível excluir a transação.", e a lista não recarrega.
- **16. Clique repetido**: um novo "Excluir" na mesma linha antes de a lista recarregar não envia outro pedido; a linha mostra a exclusão em andamento, e a lista mostra a restauração em andamento.

### Excluir várias

Exemplos com 120 transações que atendem aos filtros, 50 delas carregadas.

- **24. Botão**: sem nada selecionado, o cabeçalho não tem o botão. Ao marcar 3 linhas, "Excluir 3" aparece antes das outras ações; desmarcá-las o tira.
- **25. Excluir**: "Excluir 3" abre "Excluir 3 transações?", com "Esta ação não pode ser desfeita.", "Cancelar" e "Excluir". Confirmar exclui as 3, fecha o diálogo, mostra "3 transações excluídas.", limpa a seleção e recarrega a lista, que passa a "117 transações".
- **26. Desistir**: "Cancelar", Esc ou um clique fora fecham o diálogo sem excluir nada, e a seleção continua como estava.
- **27. Todas, inclusive as não carregadas**: com "Selecionar todas as 120" e uma linha desmarcada, "Excluir 119" exclui as 119 que atendem aos filtros, e só a desmarcada fica. As transações fora dos filtros não são tocadas.
- **28. Acima do limite**: com 2.001 ou mais selecionadas, o botão fica desabilitado, com "Selecione até 2.000 para excluir." ao lado. Desmarcar até restarem 2.000 o habilita.
- **29. Já excluídas em outra janela**: das 3 selecionadas, uma já não existe: a mensagem é "2 transações excluídas.". Se nenhuma existe mais: "As transações selecionadas já não existiam.". Nos dois casos, a seleção é limpa e a lista recarrega.
- **30. Falha ao excluir**: com a API recusando ou fora do ar, o diálogo continua aberto, com o foco em "Excluir", a mensagem de erro aparece, e a seleção e a lista ficam como estavam. Confirmar de novo tenta de novo; "Cancelar" fecha o diálogo e recarrega a lista, porque a exclusão pode ter acontecido sem a resposta chegar.
- **31. Falha ao preparar**: se a busca das não carregadas falha, o diálogo não abre, aparece "Não foi possível carregar as transações selecionadas.", e a seleção continua.
- **32. Lista mudou na preparação**: com "Selecionar todas as 120" e uma desmarcada, outra janela importa 41 transações que atendem aos filtros antes do clique em "Excluir 119". O diálogo pergunta "Excluir 160 transações?" e avisa "A lista mudou: eram 119 selecionadas.".
- **33. Desmarcada que sai de vista**: com todas selecionadas, o usuário desmarca uma transação e a edita para uma data antiga, que a leva para depois das linhas carregadas. Ela continua desmarcada e não é excluída.

### Filtrar

- **18. Filtros**: a descrição filtra por parte do texto, sem diferenciar maiúsculas nem acentos ("salario" acha "Salário"). Tipo, categoria, conta e mês restringem a lista e se combinam; cada "Limpar …" desfaz o seu filtro.
- **20. Escolha repetida**: escolher de novo o mesmo mês ou redigitar o texto já aplicado não refaz a consulta nem mostra o indicador de carregamento.
- **21. Dia no filtro "Mês"**: escolher um dia na visão de dias aplica o mês daquele dia, o campo e a lista concordam, e "Limpar mês" aparece.

### Vindo de outra página

- **22. Endereço com filtros**: o link da quantidade de transações de uma categoria ([001](../001-categorias/spec.md)) abre a página com a categoria escolhida no filtro; com mês escolhido lá, o link traz também `&month=YYYY-MM`. O link do movimento do mês de uma conta ([004](../004-contas/spec.md)) abre com a conta e o mês, e o "Ver todas" do painel de relatórios ([003](../003-relatorios/spec.md)), com o mês.
- **23. Mês inválido no endereço**: um mês fora do formato `YYYY-MM`, sem outro filtro, é ignorado: a lista abre sem filtro de mês, e o mês sai do endereço.

### Mudanças que terminam em outra tela

A pessoa pede uma mudança numa tela e já está em outra quando a API a aceita: clicou em "Desfazer" depois de trocar de tela, ou saiu antes de a resposta chegar.

- **38. "Desfazer" em outra tela**: depois de excluir "Feira", uma saída de R$ 50,00 com a data de hoje, a pessoa abre "Contas" e clica em "Desfazer". Aparece `Transação "Feira" restaurada.`, e o "Saldo atual" da conta cai R$ 50,00 sem "Recarregar". É igual com "Transações", "Categorias" ou "Relatórios" aberta, e ao desfazer a exclusão de uma conta ou de uma categoria.
- **39. Importação que termina depois da saída**: quem sai durante o envio e abre "Relatórios" vê ali "297 transações importadas.", e os blocos passam a contá-las.
- **40. O que a pessoa fez continua**: na atualização, a tela mantém os filtros, o texto em digitação, a ordenação, o mês, a posição da rolagem, o foco e as linhas marcadas, e um diálogo aberto continua aberto, com o que foi digitado e as opções que tinha. A exceção é a mesma de "Recarregar": um "Excluir" que ainda prepara o seu diálogo é cancelado (FR-039, e o FR-028 da [001](../001-categorias/spec.md)).
- **41. Tela ainda carregando**: se a API aceita a mudança enquanto a tela aberta ainda busca os dados, o que ela acaba mostrando já inclui a mudança.
- **42. Recusa**: um "Desfazer" recusado depois da troca de tela mostra só a mensagem de erro, e a tela aberta não busca nada. Se a mensagem oferece "Tentar de novo" e a nova tentativa dá certo, a tela aberta se atualiza, como no cenário 38.

### Casos-limite

**Lista e filtros**

- A data exibida e a salva são o dia do calendário, igual em qualquer fuso: 24/09/2026 entra no filtro de setembro de 2026 para qualquer usuário.
- A primeira carga e cada mudança de filtro ou de ordenação não mostram linhas até as transações, as categorias e as contas chegarem, porque cada linha depende do nome e da cor da categoria e da conta; uma falha só das categorias, ou só das contas, mostra também "Não foi possível carregar as transações.". Numa recarga da mesma lista, as linhas atuais ficam à vista, sem indicador, até a nova versão chegar; o indicador só ocupa o lugar de uma lista vazia ou em erro.
- Uma transação cuja categoria não está entre as carregadas (criada em outra janela depois de a página abrir) aparece sem etiqueta até "Recarregar".
- Duas categorias com o mesmo nome e a mesma cor não se distinguem nas opções; as mensagens padrão não dizem o que fazer em seguida. Ambos são comportamento aceito.
- A ordenação por "Valor" usa o valor com sinal: do maior para o menor, as maiores entradas ficam no topo; do menor para o maior, as maiores saídas.
- Uma busca só com espaços equivale a não buscar.
- `categoryId` malformado no endereço mostra "Não foi possível carregar as transações."; um id bem formado de categoria inexistente, ou excluída depois, traz a lista vazia, com o campo "Categoria" em branco. "Limpar categoria" volta à lista completa. Vale o mesmo para a conta, e então "Nova transação" começa com a primeira.
- Os filtros escolhidos na página e a ordenação passam a fazer parte do endereço, menos a descrição, e escolher "Transações" no menu com a página aberta tira os filtros e volta à ordem padrão ([007](../007-navegacao/spec.md), FR-003 a FR-007).

**Registrar e corrigir**

- O valor aceita vírgula ou ponto como separador decimal ("12,50" e "12.50"), mas não milhar nem sinal: "8.600,00" e "-12" são recusados, "8600" é aceito. A API também recusa mais de duas casas e o que passa de R$ 9.999.999.999.999,99.
- A descrição para de aceitar texto aos 255 caracteres, com o contador "N/255"; espaços nas pontas são removidos.
- Numa transação nova, o erro da descrição só aparece depois de a pessoa passar pelo campo ou tentar salvar, como nos outros campos. Enquanto aparece, ele toma o lugar do contador "N/255".
- As transações antigas que não tinham descrição receberam da API o nome da categoria delas. É uma descrição comum: aparece, é buscada, ordenada e editada como as outras, e renomear a categoria, ou trocar a da transação, não a muda.
- A data aceita qualquer dia, passado ou futuro.
- Editar ou excluir uma transação que já não existe é recusado com "Transação não encontrada.". Ao excluir, a linha fica até "Recarregar". Ao editar, a página se recarrega (FR-053), e a linha sai; o diálogo continua aberto, e "Salvar" é recusado de novo até a pessoa o fechar. Editar a mesma transação em duas janelas não avisa conflito: vale a última gravação.
- Se a categoria ou a conta que não existe mais era a única, o campo fica vazio e sem opções, e resta "Cancelar". O "Nova transação" seguinte diz o que cadastrar (FR-019).
- "Desfazer" só existe enquanto a mensagem está à vista; outra mensagem no intervalo toma o lugar dela. A transação restaurada é um registro novo (a API não desfaz exclusões), com a data que a API tinha devolvido. Se a API a registrou e só a resposta se perdeu, "Tentar de novo" registra outra igual, que conta nos saldos: as duas aparecem na lista, e a que sobra pode ser excluída, como num segundo "Salvar" nessa situação.

**Excluir várias**

- Uma linha carregada vale como o usuário a viu: se outra janela a editou e ela já não atende aos filtros, ela é excluída mesmo assim, porque foi marcada. Só a preparação consulta a API de novo.
- Se a lista mudar em outra janela, a quantidade do diálogo, e não a do botão, é a que vale: ela conta as transações que serão de fato pedidas. Uma transação que passe a atender aos filtros depois de o diálogo abrir não é excluída.
- Se a lista mudar durante a própria preparação, uma transação pode não ser identificada, como entre os lotes da [005](../005-paginacao/spec.md): ela não é contada nem excluída, e continua na lista. Se, na mesma leitura, outra janela excluir uma transação e incluir outra, a contagem não acusa a mudança, e uma desmarcada não carregada que tenha sido pulada volta a contar como selecionada; ela só seria excluída se o usuário desistisse e pedisse a exclusão de novo. O caso é aceito.
- Sair da página pelo navegador com o diálogo aberto, ou só trocar os filtros dela com o "Voltar" ([007](../007-navegacao/spec.md)), o fecha sem excluir; com o pedido já enviado, ele segue, e a mensagem do resultado aparece na página em que o usuário estiver. Fechar a aba não avisa nada.
- O diálogo não tem tempo máximo de espera, como o "Salvar".
- Com todas selecionadas, uma transação excluída pela linha e trazida de volta por "Desfazer" volta marcada (FR-024 da 005) e entra na exclusão em massa seguinte.
- O botão usa o total da última resposta, como o contador; se outra janela mudou a lista, "Recarregar" o corrige. A exceção é uma desmarcada que saiu da lista sem a página saber: até a lista inteira ser lida, o botão pode mostrar menos do que está selecionado (FR-032 da 005). O número do diálogo é sempre o exato.
- Se a exclusão dá certo e a recarga falha, a mensagem de sucesso aparece do mesmo jeito, a seleção já está limpa e a lista mostra o seu erro.
- A resposta pode se perder depois de a API excluir. A tela mostra a falha, e confirmar de novo é seguro: a API responde que não havia mais nada a excluir (cenário 29).

**Mudanças que terminam em outra tela** (os quatro são aceitos)

- Entre o clique em "Desfazer" e a resposta, a tela aberta não mostra o andamento: quem avisa é a mensagem do resultado.
- Uma mudança sem resposta pode ter sido registrada. A tela aberta não se atualiza, e "Recarregar" mostra se foi; ao importar o mesmo arquivo de novo, as transações já registradas aparecem desmarcadas, como possíveis duplicadas ([006](../006-importacao-de-transacoes/spec.md)).
- Com todas as linhas selecionadas pelo cabeçalho, as que chegam na atualização chegam marcadas, como em qualquer recarga (FR-024 da 005). O botão e o diálogo da exclusão mostram a quantidade nova.
- Uma conta ou categoria restaurada tem outra identidade: um filtro que ainda aponta para a antiga mostra a lista vazia até ser limpo.

## Requisitos

### Página e lista

- **FR-001**: A aplicação DEVE oferecer a página de transações em `/transactions`, com o cabeçalho "Transações", carregada só quando aberta, e um item "Transações" no menu lateral, marcado como a página atual enquanto ela está aberta.
- **FR-002**: O endereço raiz da aplicação DEVE levar à página de transações, que é a página inicial.
- **FR-003**: A página DEVE listar as transações numa tabela com as colunas "Data", "Descrição", "Categoria", "Conta" e "Valor" e as ações "Editar" e "Excluir" em cada linha, na ordem devolvida pela API.
- **FR-035**: A lista de transações DEVE seguir a rolagem infinita, a seleção, a ordenação por coluna, os filtros à vista, o cabeçalho fixo e o contador da [005](../005-paginacao/spec.md) (FR-014 a FR-030). As colunas ordenáveis são "Data" (o padrão, das mais recentes para as mais antigas), "Descrição", "Categoria", "Conta" e "Valor" (do maior para o menor); e o contador conta "transações" ("1 transação"). Mudar a ordenação DEVE manter os filtros, e mudar um filtro DEVE manter a ordenação.
- **FR-047**: O checkbox de cada linha DEVE se chamar "Selecionar <descrição> de <dd/mm/aaaa>".
- **FR-004**: A data DEVE aparecer como dd/mm/aaaa e ser o dia do calendário registrado, igual em qualquer fuso horário.
- **FR-046**: A data DEVE ir à API só como o dia escolhido. A lista e o formulário DEVEM mostrar o dia que a API devolve, em qualquer fuso (FR-004), venha a data com ou sem hora.
- **FR-005**: A categoria DEVE aparecer como uma etiqueta com o nome dela, preenchida com um tom claro da cor da categoria e escrita num tom escuro da mesma cor (os dois trocam de lugar no tema escuro), com contraste de pelo menos 7:1 entre eles.
- **FR-006**: O valor DEVE aparecer em reais, com formatação pt-BR: as saídas com sinal negativo, na cor do texto (por exemplo, "-R$ 186,42"), e as entradas em verde e negrito (por exemplo, "R$ 8.600,00"), como todo movimento ([008](../008-novo-visual/spec.md), FR-006).
- **FR-007**: Transações vizinhas na lista com a mesma data DEVEM aparecer agrupadas, sem linha divisória entre elas.
- **FR-034**: As categorias da página (o filtro "Categoria", o campo "Categoria" do formulário e a etiqueta de cada linha) DEVEM ser a lista completa da [005](../005-paginacao/spec.md) (FR-011), em ordem de nome. Uma falha dela segue o FR-009 e o FR-019.
- **FR-008**: Na primeira carga e a cada mudança de filtro ou de ordenação, a página DEVE mostrar um indicador de carregamento no lugar das linhas até receber as transações, as categorias e as contas; numa recarga da mesma lista, DEVE manter as linhas atuais à vista até a nova versão chegar.
- **FR-009**: Sem transações para mostrar, a página DEVE exibir "Nenhuma transação encontrada."; se as transações, as categorias ou as contas falharem ao carregar, DEVE exibir "Não foi possível carregar as transações." no lugar das linhas.
- **FR-010**: O botão "Recarregar" do cabeçalho DEVE buscar de novo as transações, as categorias e as contas.
- **FR-011**: Com mais transações do que cabem na janela, só a lista DEVE rolar; o cabeçalho da página, com as suas ações, e os filtros DEVEM continuar à vista.
- **FR-030**: Os botões que só mostram um ícone DEVEM ter o nome da ação para leitores de tela ("Recarregar", "Editar", "Excluir" e os "Limpar …" dos filtros), e os do cabeçalho e das linhas DEVEM mostrá-lo também como dica; os "Limpar …" dos filtros ficam sem dica. Os nomes acessíveis dos calendários dos campos "Data" e "Mês" DEVEM estar em português (por exemplo, "Abrir calendário"), e vale para todos os calendários da aplicação.
- **FR-032**: Descrições, nomes de categoria e de conta e mensagens da API DEVEM ser exibidos como texto, nunca interpretados como marcação.

### Filtros e endereço

- **FR-024**: A página DEVE oferecer os filtros "Descrição" (busca por parte da descrição, sem diferenciar maiúsculas de minúsculas nem acentos), "Tipo" ("Todos", "Entradas" ou "Saídas"), "Categoria" ("Todas" ou uma das categorias, em ordem de nome), "Conta" (004, FR-012) e "Mês" (escolhido num calendário de meses, exibido como MM/aaaa, e "Todos os meses" quando vazio), e DEVE mostrar só as transações que atendem a todos os filtros preenchidos. No "Mês", escolher um dia na visão de dias, aberta pelo botão do ano, DEVE aplicar o mês daquele dia, com o "Limpar mês" à vista, e o campo e a lista DEVEM sempre concordar; um dia do mês já aplicado não muda nada (FR-031).
- **FR-025**: A busca por descrição DEVE ser aplicada depois de uma pausa de 300 ms na digitação, ou assim que o usuário sai do campo; os outros filtros DEVEM ser aplicados assim que escolhidos.
- **FR-026**: Cada filtro preenchido DEVE oferecer um botão que o limpa ("Limpar descrição", "Limpar tipo", "Limpar categoria", "Limpar conta", "Limpar mês"), visível só enquanto o filtro está preenchido, e limpar o tipo, a categoria ou a conta NÃO DEVE abrir a lista de opções do filtro.
- **FR-028**: O endereço DEVE guardar o tipo, a categoria (`?categoryId=<id>`), a conta (`?accountId=<id>`), o mês (`?month=YYYY-MM`) e a ordenação, e a página DEVE abrir com eles, juntos ou separados, como diz a [007](../007-navegacao/spec.md) (FR-003 a FR-007). O padrão é nenhum filtro e a ordem por "Data", da mais recente para a mais antiga. As outras páginas usam esses parâmetros: a categoria vem do link da página de categorias, que leva também o mês escolhido nela ([001](../001-categorias/spec.md), FR-004); a conta, com o mês, da página de contas ([004](../004-contas/spec.md)); e o mês, também do painel de relatórios ([003](../003-relatorios/spec.md)).
- **FR-029**: Um mês no endereço fora do formato YYYY-MM (como `setembro`, `2026-9` ou `2026-09-01`) ou com um mês inexistente (como `2026-13` ou `2026-00`) DEVE ser ignorado, como se o endereço não trouxesse mês, e sair do endereço.
- **FR-031**: A filtragem e a ordenação DEVEM acontecer na fonte dos dados (a API), com uma única nova consulta da lista a cada mudança de filtro ou de ordenação; as categorias e as contas DEVEM ser buscadas só ao abrir a página, em "Recarregar", na atualização do FR-048 e na recusa do FR-053. Escolher de novo o mesmo mês NÃO DEVE refazer a consulta, e a lista DEVE ficar como está; da mesma forma, a busca por descrição NÃO DEVE refazer a consulta quando o texto aplicado não mudou.

### Registrar e corrigir

- **FR-012**: "Nova transação", no cabeçalho, DEVE abrir o diálogo "Nova transação" (salvo nos casos da FR-019), e "Editar", numa linha, DEVE abrir o diálogo "Editar transação", ambos com o tipo ("Entrada" ou "Saída", num grupo com o nome acessível "Tipo"), o "Valor" em reais e sem sinal (com o prefixo "R$" e o marcador "0,00" quando vazio), a "Data" com calendário, a "Categoria", escolhida entre as categorias cadastradas em ordem de nome, a "Conta" (004, FR-010) e a "Descrição", e com os botões "Cancelar" e "Salvar".
- **FR-013**: O diálogo de uma transação nova DEVE começar com "Saída", o valor vazio, a data de hoje (a do computador do usuário), a primeira categoria da lista, a conta que a 004 define e a descrição vazia; o de edição DEVE começar com os dados da transação: o tipo pelo sinal do valor, o valor sem sinal com vírgula e duas casas decimais (por exemplo, "186,42" e "8600,00"), a data, a categoria, a conta e a descrição.
- **FR-014**: O formulário DEVE exigir um valor feito só de algarismos, com até duas casas decimais separadas por vírgula ou ponto, diferente de zero e com até 13 algarismos na parte inteira ("Informe um valor válido"); uma data válida, escolhida no calendário ou digitada como dia/mês/ano, com o ano em quatro algarismos e com ou sem zeros à esquerda ("Informe uma data válida" para qualquer outro formato e para as datas inexistentes); uma categoria ("Escolha uma categoria"); a conta (004, FR-010); e a descrição (FR-045). DEVE também limitar a descrição a 255 caracteres, com um contador no formato "N/255"; com algum campo inválido, "Salvar" DEVE apontar os erros, não enviar nada e manter o diálogo aberto.
- **FR-045**: O formulário DEVE exigir a descrição, com o campo marcado como obrigatório, como os outros. Vazia ou só com espaços, inclusive o não separável, "Salvar" DEVE mostrar "Informe uma descrição" no campo e seguir o FR-014: nada é enviado, e o diálogo continua aberto.
- **FR-015**: Ao salvar, a transação DEVE ser registrada com o valor negativo para "Saída" e positivo para "Entrada", com o dia escolhido como data e com a descrição sem os espaços das pontas.
- **FR-016**: Depois de "Salvar", com os campos válidos, o diálogo DEVE continuar aberto até a resposta da API. Durante a espera, "Salvar" DEVE mostrar um spinner, os campos DEVEM ficar desabilitados, com os valores à vista, e nem um segundo "Salvar", nem "Cancelar", nem Esc, nem um clique fora DEVEM ter efeito; o foco do teclado NÃO DEVE passar à página de trás. Assim, nenhuma mudança é aceita depois do envio, e nenhuma resposta chega com o diálogo já fechado, a não ser pelo "Voltar" do navegador que sai da página, que fecha o diálogo sem cancelar o pedido (FR-048). Quando a API aceita, o diálogo fecha; numa recusa ou falha, DEVE continuar aberto com o que foi digitado, habilitar os campos, devolver o foco para onde estava ao salvar, se a pessoa não o levou a outro controle, e mostrar a mensagem (FR-018); a exceção é uma escolha que não existe mais (FR-053). "Cancelar", ou fechar o diálogo sem um "Salvar" em andamento, NÃO DEVE salvar nada nem mostrar mensagem; com algo mudado, vale o FR-043 da [001](../001-categorias/spec.md). A regra é a mesma da página de categorias.
- **FR-053**: Quando a API recusar um "Salvar" porque algo não existe mais (404), a página DEVE se recarregar, com o mesmo efeito do seu "Recarregar", e o diálogo DEVE passar a oferecer as categorias e as contas que existem. Uma escolha que saiu da lista DEVE dar lugar ao campo vazio, com o erro dele (FR-014), sem mover o foco, mesmo que a pessoa já tenha salvado de novo; o resto, inclusive uma escolha nova que existe, NÃO DEVE mudar. Se uma das duas buscas falhar, o diálogo DEVE continuar com as opções dela que tinha, e a página mostra o seu estado de erro. As outras recusas e falhas NÃO DEVEM recarregar nada, nem uma recusa que chega depois de a pessoa sair da página (FR-051).
- **FR-017**: Um salvamento bem-sucedido DEVE mostrar "Transação criada." ou "Transação salva." por 3 segundos e recarregar a lista com os filtros e a ordenação em uso. Quando a transação salva não atende aos filtros em uso, e por isso não aparece na lista recarregada, a mensagem DEVE avisar isso, por 5 segundos e sem mudar os filtros: "Transação criada, mas ela não aparece com os filtros em uso." ou "Transação salva, mas ela não aparece com os filtros em uso.".
- **FR-018**: Um salvamento recusado DEVE mostrar, por 5 segundos e com a ação "Fechar", a mensagem da API ou, quando ela não informar o motivo, "Não foi possível salvar a transação.", sem recarregar a lista, a não ser no caso do FR-053.
- **FR-019**: Enquanto as categorias estiverem em falha, "Nova transação" NÃO DEVE abrir o diálogo e DEVE mostrar "Não foi possível carregar as categorias. Tente novamente.", por 5 segundos e com a ação "Fechar". Sem nenhuma categoria cadastrada, "Nova transação" NÃO DEVE abrir o diálogo e DEVE mostrar "Cadastre uma categoria antes de registrar uma transação.", por 5 segundos e com a ação "Ver categorias", que abre a página de categorias; sem conta e sem categoria, a mensagem é a da conta (004, FR-011). E, até a primeira carga das categorias terminar, "Nova transação" DEVE ficar desabilitado.

### Excluir uma

- **FR-020**: "Excluir" DEVE excluir a transação na hora, sem pedir confirmação, recarregar a lista e mostrar `Transação "<descrição>" excluída.` com a ação "Desfazer" por 10 segundos, com a descrição como o FR-042 da [001](../001-categorias/spec.md) diz. Um novo "Excluir" na mesma linha antes de a lista recarregar NÃO DEVE enviar outro pedido, e a página DEVE mostrar que a exclusão, ou a restauração (FR-021), está em andamento (spinner no "Excluir" da linha; barra de progresso sobre a lista na restauração).
- **FR-021**: "Desfazer" DEVE registrar de novo a transação excluída, com a mesma data, valor, categoria, conta e descrição, mostrar `Transação "<descrição>" restaurada.` por 3 segundos e recarregar a lista. Uma recusa ou uma falha DEVE seguir o FR-040 da [001](../001-categorias/spec.md), com `Não foi possível restaurar a transação "<descrição>".`.
- **FR-022**: Uma exclusão recusada DEVE mostrar, por 5 segundos e com a ação "Fechar", a mensagem da API ou, sem motivo informado, "Não foi possível excluir a transação.", sem recarregar a lista.

### Excluir várias

- **FR-036**: Com ao menos uma transação selecionada, o cabeçalho da página DEVE mostrar, antes das outras ações, o botão "Excluir <N>", em que N é a quantidade selecionada do contador, com o nome acessível "Excluir <N> selecionadas" ("Excluir 1 selecionada"). Sem seleção, ou enquanto o contador da lista não aparece (primeira carga, lista vazia ou erro), o botão NÃO DEVE aparecer; durante uma recarga, DEVE ficar desabilitado.
- **FR-037**: A exclusão em massa DEVE abranger exatamente as transações selecionadas, inclusive as não carregadas quando todas foram selecionadas pelo cabeçalho da tabela (FR-023 e FR-024 da [005](../005-paginacao/spec.md)), menos as desmarcadas. As não carregadas são as que atendem aos filtros em uso no momento da preparação (FR-039), cada uma contada uma vez; as carregadas valem como estão na tela. Uma transação desmarcada NÃO DEVE ser excluída, mesmo que uma recarga a deixe fora das linhas carregadas (FR-032 da 005).
- **FR-038**: Acima de 2.000 selecionadas, o botão DEVE ficar desabilitado, com o motivo à vista ao lado dele e associado a ele para leitores de tela: "Selecione até 2.000 para excluir.". Se a quantidade só passar do limite na preparação (FR-039), o diálogo NÃO DEVE abrir, e a mesma frase DEVE aparecer como mensagem de erro, por 5 segundos e com "Fechar", mantendo a seleção.
- **FR-039**: Quando todas foram selecionadas pelo cabeçalho da tabela e a lista não está inteira carregada, qualquer que seja a quantidade no botão, a página DEVE identificar as selecionadas na API antes de abrir o diálogo, com o botão mostrando o andamento e sem aceitar outro clique. Uma falha DEVE mostrar "Não foi possível carregar as transações selecionadas.", por 5 segundos e com "Fechar", sem abrir o diálogo e mantendo a seleção. Mudar a seleção, um filtro ou a ordenação, usar outra ação da página ("Recarregar", "Importar", "Nova transação", "Editar" ou "Excluir" de uma linha, ou "Desfazer"), uma recarga da lista, qualquer que seja a origem, ou sair da página DEVE cancelar a preparação, sem abrir o diálogo. O andamento DEVE ser anunciado a leitores de tela. Se não sobrar nenhuma a excluir, o diálogo NÃO DEVE abrir, e a página DEVE mostrar "As transações selecionadas já não estão na lista." por 5 segundos e com "Fechar", limpar a seleção, recarregar a lista e levar o foco a "Recarregar".
- **FR-040**: Nada DEVE ser excluído sem confirmação, num diálogo com o título "Excluir <N> transações?" ("Excluir 1 transação?"), em que N é a quantidade que será pedida, o texto "Esta ação não pode ser desfeita." e os botões "Cancelar", com o foco inicial, e "Excluir". Quando N difere de M, a quantidade que o botão mostrava no momento do clique, o diálogo DEVE avisar: "A lista mudou: eram <M> selecionadas." ("era 1 selecionada"). "Cancelar", Esc e um clique fora DEVEM fechar o diálogo sem excluir e sem mudar a seleção (depois de uma falha, FR-043).
- **FR-041**: Confirmada, a exclusão DEVE ir à API num único pedido. Até a resposta, o diálogo DEVE continuar aberto, com "Excluir" mostrando um spinner, e nem os botões, nem Esc, nem um clique fora DEVEM ter efeito, como no "Salvar" (FR-016). Nesse tempo, o foco do teclado NÃO DEVE passar à página de trás: ele DEVE ficar em "Excluir", ou no próprio diálogo se a pessoa clicar em outro ponto, e continuar ali se a exclusão falhar com o diálogo aberto (FR-043).
- **FR-042**: Quando a API aceita, o diálogo DEVE fechar, a seleção DEVE ser limpa, inclusive a de "todas", a lista DEVE recarregar com os filtros e a ordenação em uso, e DEVE aparecer por 3 segundos, sem "Desfazer", a quantidade que a API informou: "<N> transações excluídas." ou "1 transação excluída.". Com zero, a mensagem é "As transações selecionadas já não existiam.". O foco DEVE ir para "Recarregar", porque o botão que abriu o diálogo deixa de existir.
- **FR-043**: Quando a API recusa ou não responde, o diálogo DEVE continuar aberto, pronto para tentar de novo, e a página DEVE mostrar, por 5 segundos e com "Fechar", a mensagem da API ou, sem motivo informado, "Não foi possível excluir as transações.", sem limpar a seleção nem recarregar a lista. Confirmar de novo DEVE pedir as mesmas transações, sem nova preparação. Fechar o diálogo depois de uma falha DEVE recarregar a lista, mantendo a seleção das que voltarem.
- **FR-044**: As quantidades no botão, no diálogo e nas mensagens DEVEM usar a formatação pt-BR ("2.000").

### Mudanças que terminam em outra tela

- **FR-048**: Quando a API aceita uma mudança depois de a pessoa sair da tela em que a pediu, a tela aberta DEVE se atualizar sozinha, no máximo uma vez por mudança, com o mesmo efeito do seu "Recarregar", se for Transações, Contas, Categorias ou Relatórios. Se a atualização falhar, vale o estado de erro da tela, como em "Recarregar". As mudanças são criar, editar, excluir e restaurar uma transação, uma conta ou uma categoria, excluir várias transações e importar.
- **FR-049**: A tela que ficou para trás NÃO DEVE buscar mais nada.
- **FR-050**: Se a tela aberta ainda estiver buscando os dados quando a mudança é aceita, o que ela mostra ao terminar DEVE incluir a mudança. Se essa busca falhar, vale o estado de erro da tela.
- **FR-051**: Uma mudança recusada, ou sem resposta, NÃO DEVE atualizar a tela aberta: só a mensagem aparece.
- **FR-052**: Depois da saída, a mensagem de um salvamento aceito DEVE ser só "Transação criada." ou "Transação salva.", porque os filtros de que o FR-017 fala já não estão à vista.

## Fluxo e estados

Identidade visual em [`front/docs/design.md`](../../design.md). A lista, os diálogos e os filtros seguem os cenários acima; os estados são: carregando (indicador no lugar das linhas), vazio, erro (com "Recarregar") e recarga (linhas mantidas). As mensagens (snack bars) de sucesso duram 3 segundos, ou 5 quando também avisam algo (FR-017); as de erro, 5; a da exclusão com "Desfazer" e a de uma restauração que falhou, com "Tentar de novo", 10. As da API são sempre em português, e sem resposta dela aparece a mensagem padrão. Os filtros e a ordenação ficam no endereço, menos a descrição: abrir a página pelo menu começa sem filtros e das mais recentes para as mais antigas, e o "Voltar" do navegador a traz como estava ([007](../007-navegacao/spec.md)). A página não soma valores (totais ficam nos relatórios), usa sempre reais e é para navegadores desktop, sem layout para telas pequenas. A acessibilidade é a do Angular Material: o teclado é o dos componentes (foco preso no diálogo e devolvido ao fechá-lo, Enter salva), as mensagens são anunciadas, mas os estados da lista não, e o sinal negativo distingue uma saída de uma entrada também sem as cores.

## Critérios de sucesso

- **SC-001**: Ao abrir a aplicação, o usuário vê as suas transações, das mais recentes para as mais antigas, sem nenhuma ação além de abrir o endereço.
- **SC-002**: O usuário registra ou corrige uma transação com uma única abertura do diálogo e um "Salvar" e, quando ela atende aos filtros em uso, a vê na lista em seguida, sem recarregar a página; quando não atende, a mensagem de sucesso o avisa disso (FR-017).
- **SC-003**: Em 100% das linhas, o usuário distingue uma entrada de uma saída pelo sinal e pela cor do valor, sem abrir a transação; e, em 100% das linhas cuja categoria está entre as carregadas, reconhece a categoria pelo nome e pela cor.
- **SC-004**: Uma exclusão de uma transação feita por engano é desfeita com um único clique, em até 10 segundos, enquanto a mensagem dela está à vista, e a transação volta com a mesma data, valor, categoria, conta e descrição.
- **SC-005**: Vindo da página de categorias, da de contas ou do painel de relatórios, o usuário vê as transações daquela categoria, daquela conta ou daquele mês com um único clique, sem escolher filtros à mão.
- **SC-006**: 100% das falhas de carregamento, de salvamento e de exclusão mostram uma mensagem ao usuário, que é a da API ou uma mensagem padrão, e nenhuma mostra detalhes técnicos, como o código de status ou a resposta bruta da API.
- **SC-007**: Escolher de novo o mesmo mês não faz nenhuma consulta; e digitar uma busca faz no máximo uma consulta por pausa de 300 ms na digitação, e não uma por tecla, e nenhuma quando o texto aplicado não muda.
- **SC-008**: Uma descrição, um nome de categoria ou de conta ou uma mensagem da API com marcação (por exemplo, `<b>teste</b>`) aparece literalmente, como texto, em 100% dos lugares da página: a célula "Descrição" e as etiquetas da categoria e da conta na lista; as opções e o valor escolhido dos filtros "Categoria" e "Conta" e dos mesmos campos do formulário; e as mensagens (snack bars).
- **SC-010**: Abrir a página faz uma consulta de transações (o primeiro lote, de até 50) e as das listas completas: ⌈C/100⌉ de categorias (uma só com até 100) e as de contas ([004](../004-contas/spec.md), SC-008). Carregar um lote, mudar um filtro ou mudar a ordenação faz uma única consulta de transações, sem buscar as categorias e as contas de novo; só "Recarregar", a atualização do FR-048 e a recusa do FR-053 as buscam. Uma janela alta pede também os lotes que a preenchem (SC-006 da [005](../005-paginacao/spec.md)).
- **SC-011**: O usuário exclui de 1 a 2.000 transações selecionadas com dois cliques, "Excluir <N>" e a confirmação.
- **SC-012**: Sem preparação (FR-039), a exclusão em massa faz um único pedido além da recarga da lista. A preparação, quando há, faz no máximo ⌈T/100⌉ consultas, em que T é o total da lista.
- **SC-013**: Com 2.000 selecionadas e só 50 carregadas, o diálogo abre em até 2 s depois do clique, no ambiente local de desenvolvimento.
- **SC-014**: Em 100% dos casos, o conjunto excluído é o que o diálogo contou, menos as que já não existiam: nenhuma desmarcada, nenhuma não carregada fora dos filtros e nenhuma surgida depois da preparação é excluída.
- **SC-015**: 100% das transações registradas ou corrigidas pela página têm descrição, e nenhum "Salvar" sem ela chega à API.
- **SC-016**: Com o computador em America/Sao_Paulo, em UTC e em Asia/Tokyo, o dia na lista, no formulário e no que vai à API é o mesmo em 100% das transações.
- **SC-017**: Em 100% das mudanças do FR-048, a tela aberta mostra, sem nenhuma ação da pessoa, o que "Recarregar" mostraria.
- **SC-018**: Cada uma dessas mudanças custa, no máximo, as consultas de um "Recarregar" da tela aberta, que se somam às de abri-la, e nenhuma da tela deixada. Uma mudança que termina na própria tela continua com as consultas de hoje.

Fora o SC-013 e o SC-008 da [005](../005-paginacao/spec.md), não há meta de tempo (uso pessoal, centenas de transações por mês).

## Fora de escopo

O back; melhorias de acessibilidade (teclado, anúncio dos estados da lista, prazo do "Desfazer"), numa feature própria junto com as da [001](../001-categorias/spec.md); totais e comparações; quem pode ver ou mudar as transações (aplicação de um único usuário); "Desfazer" na exclusão em massa; excluir mais de 2.000 de uma vez; outras ações em massa, como trocar a categoria ou a conta; excluir em massa categorias ou contas; mostrar no diálogo a soma ou a lista das transações; sugerir uma descrição, pela categoria ou pelas transações anteriores; distinguir na lista as descrições que vieram do nome da categoria; atualizar sozinhas a Importação e os Layouts, porque trocar as opções no meio da conferência mexeria no que a pessoa já escolheu (ir a outra tela e voltar as traz); perceber mudanças feitas em outra aba ou janela ("Recarregar" as traz); e levar o foco ao primeiro campo com erro.
