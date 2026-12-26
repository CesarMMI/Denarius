# Gestão de transações

## Objetivo

A página `/transactions`, também a página inicial, lista as transações do usuário e permite registrar, corrigir, excluir (com "Desfazer"), filtrar e ordenar, para conferir de onde veio e para onde foi o dinheiro. Consome as APIs de transações e de categorias ([`back/docs/api.md`](../../../../back/docs/api.md); contratos em [`back/docs/features/002-transacoes/contracts/`](../../../../back/docs/features/002-transacoes/contracts/) e [`001-categorias`](../../../../back/docs/features/001-categorias/contracts/)) e não muda o back.

## Cenários

**Lista**
1. Ao abrir a aplicação ou escolher "Transações" no menu, a lista abre, com o item marcado como página atual.
2. Cada linha mostra data (dd/mm/aaaa), descrição, categoria numa etiqueta na cor dela e valor em reais, das mais recentes para as mais antigas. Saída aparece negativa e em vermelho ("-R$ 186,42"); entrada, sem destaque ("R$ 8.600,00").
3. Transações vizinhas com a mesma data não têm divisória entre elas, em qualquer ordenação; a divisória só separa datas diferentes.
4. Enquanto a lista não chega, um indicador de carregamento ocupa o lugar das linhas. Sem transações: "Nenhuma transação encontrada.". Se as transações ou as categorias falham: "Não foi possível carregar as transações.", e "Recarregar" busca as duas de novo.
5. Com mais transações do que cabem na janela, só a lista rola; o cabeçalho e os filtros continuam à vista.

**Registrar e corrigir**
6. "Nova transação" abre o diálogo com "Saída", valor vazio, data de hoje e a primeira categoria. Salvar "Saída", "12,50" e "  Pão  " registra -12,50 com a descrição "Pão" e mostra "Transação criada."; "Entrada", "8600" e descrição em branco registra 8.600,00 sem descrição.
7. "Editar" abre "Editar transação" com tipo, valor sem sinal ("186,42"), data, categoria e descrição; salvar mostra "Transação salva.".
8. Valor vazio ou inválido (letras, sinal, mais de duas casas, zero, mais de 13 algarismos inteiros) mostra "Informe um valor válido"; sem data válida, "Informe uma data válida"; sem categoria, "Escolha uma categoria". O diálogo continua aberto.
9. A data digitada vale como dia/mês/ano: "5/9/2026" e "05/09/2026" são 5 de setembro; "2026-09-24" e "31/02/2026" são recusadas.
10. "Cancelar" ou fechar o diálogo, sem "Salvar" em andamento, não salva nada nem mostra mensagem.
11. Com a API recusando (por exemplo, "Categoria não encontrada."), o diálogo continua aberto com o que foi digitado, a mensagem aparece com "Fechar" e a lista não recarrega; sem motivo informado, "Não foi possível salvar a transação.".
12. Com as categorias em falha, "Nova transação" não abre o diálogo e mostra "Não foi possível carregar as categorias. Tente novamente.". Sem nenhuma categoria cadastrada, não abre o diálogo e mostra "Cadastre uma categoria antes de registrar uma transação." com a ação "Ver categorias"; até a primeira carga das categorias terminar, o botão fica desabilitado.
13. Com a lista filtrada por um mês passado, criar uma transação de hoje mostra um aviso de que ela não aparece com os filtros em uso (por exemplo, "Transação criada, mas ela não aparece com os filtros em uso."), sem mudar os filtros.

**Excluir**
14. "Excluir" exclui na hora, sem confirmação, recarrega a lista e mostra "Transação excluída." com "Desfazer" por 5 segundos; "Desfazer" registra de novo a transação (mesmos data, valor, categoria e descrição) e mostra "Transação restaurada.".
15. Se a exclusão falha (por exemplo, "Transação não encontrada."), aparece a mensagem da API ou "Não foi possível excluir a transação.", e a lista não recarrega.
16. Um novo "Excluir" na mesma linha antes de a lista recarregar não envia outro pedido; a linha mostra a exclusão em andamento e a lista mostra a restauração em andamento.

**Filtrar e ordenar**
17. Os filtros começam ocultos; "Exibir filtros"/"Ocultar filtros" os mostra e oculta sem limpá-los.
18. A descrição filtra por parte do texto, sem diferenciar maiúsculas nem acentos ("salario" acha "Salário"). Tipo, categoria e mês restringem a lista e se combinam; cada "Limpar …" desfaz o seu filtro.
19. "Menor valor primeiro" no menu recarrega a lista nessa ordem, mantendo os filtros, e o botão passa a "Ordenar: Menor valor primeiro".
20. Escolher de novo a ordenação em uso, o mesmo mês ou redigitar o texto já aplicado não refaz a consulta nem mostra o indicador de carregamento.
21. No filtro "Mês", escolher um dia na visão de dias aplica o mês daquele dia, o campo e a lista concordam, e "Limpar mês" aparece.

**Vindo de outra página**
22. O link da quantidade de transações de uma categoria ([001-categorias](../001-categorias/spec.md)) abre a página com os filtros à vista e a categoria escolhida; com mês escolhido lá, o link traz também `&month=YYYY-MM`. O "Ver todas" do painel de relatórios ([003-relatorios](../003-relatorios/spec.md)) abre com o mês escolhido.
23. Um mês fora do formato `YYYY-MM` no endereço, sem outro filtro, é ignorado: lista sem filtro de mês e filtros ocultos.

**Casos-limite**
- Transação sem descrição: célula vazia, e nunca aparece numa busca por descrição. Uma busca só com espaços equivale a não buscar.
- A data exibida e a salva são o dia do calendário, igual em qualquer fuso: 24/09/2026 entra no filtro de setembro de 2026 para qualquer usuário.
- A primeira carga e cada mudança de filtro ou de ordenação não mostram linhas até as transações e as categorias chegarem, porque cada linha depende do nome e da cor da categoria; uma falha só das categorias mostra também "Não foi possível carregar as transações.". Numa recarga da mesma lista, as linhas atuais ficam à vista, sem indicador, até a nova versão chegar; o indicador só ocupa o lugar de uma lista vazia ou em erro.
- Uma transação cuja categoria não está entre as carregadas (criada em outra janela depois de a página abrir) aparece sem etiqueta até "Recarregar".
- O valor aceita vírgula ou ponto como separador decimal ("12,50" e "12.50"), mas não milhar nem sinal: "8.600,00" e "-12" são recusados, "8600" é aceito. A API também recusa mais de duas casas e o que passa de R$ 9.999.999.999.999,99.
- A descrição para de aceitar texto aos 255 caracteres, com o contador "N/255"; espaços nas pontas são removidos, e só espaços vira "sem descrição".
- A data aceita qualquer dia, passado ou futuro.
- "Desfazer" só existe enquanto a mensagem está à vista; outra mensagem no intervalo toma o lugar dela. A transação restaurada é um registro novo (a API não desfaz exclusões), e uma falha ao restaurar mostra as mensagens de um salvamento recusado.
- Editar ou excluir uma transação que já não existe é recusado com "Transação não encontrada.", e a linha fica até "Recarregar". Editar a mesma transação em duas janelas não avisa conflito: vale a última gravação.
- Ocultar os filtros não os limpa e nada indica que há filtro em uso (indicador é trabalho futuro).
- Duas categorias com o mesmo nome e a mesma cor não se distinguem nas opções; as mensagens padrão não dizem o que fazer em seguida. Ambos são comportamento aceito.
- "Menor valor primeiro" e "Maior valor primeiro" usam o valor com sinal (as maiores saídas, ou as maiores entradas, no topo). Em "Descrição (A–Z)", transações sem descrição vêm primeiro; em "(Z–A)", por último.
- `categoryId` malformado no endereço mostra "Não foi possível carregar as transações." com os filtros à vista; um id bem formado de categoria inexistente traz a lista vazia. "Limpar categoria" volta à lista completa.
- O endereço só define os filtros iniciais: os filtros escolhidos depois não o alteram, e escolher "Transações" no menu com a página aberta não a reabre nem muda filtros e ordenação.

## Requisitos

- **FR-001**: A aplicação DEVE oferecer a página de transações em `/transactions`, com o cabeçalho "Transações", carregada só quando aberta, e um item "Transações" no menu lateral, marcado como a página atual enquanto ela está aberta.
- **FR-002**: O endereço raiz da aplicação DEVE levar à página de transações, que é a página inicial.
- **FR-003**: A página DEVE listar as transações numa tabela com as colunas "Data", "Descrição", "Categoria" e "Valor" e as ações "Editar" e "Excluir" em cada linha, na ordem devolvida pela API, todas de uma vez, sem paginação.
- **FR-004**: A data DEVE aparecer como dd/mm/aaaa e ser o dia do calendário registrado, igual em qualquer fuso horário.
- **FR-005**: A categoria DEVE aparecer como uma etiqueta com o nome dela, preenchida com um tom claro da cor da categoria e escrita num tom escuro da mesma cor (os dois trocam de lugar no tema escuro), com contraste de pelo menos 7:1 entre eles.
- **FR-006**: O valor DEVE aparecer em reais, com formatação pt-BR: as saídas com sinal negativo e em vermelho (por exemplo, "-R$ 186,42") e as entradas sem destaque (por exemplo, "R$ 8.600,00").
- **FR-007**: Transações vizinhas na lista com a mesma data DEVEM aparecer agrupadas, sem linha divisória entre elas.
- **FR-008**: Na primeira carga e a cada mudança de filtro ou de ordenação, a página DEVE mostrar um indicador de carregamento no lugar das linhas até receber as transações e as categorias; numa recarga da mesma lista, DEVE manter as linhas atuais à vista até a nova versão chegar.
- **FR-009**: Sem transações para mostrar, a página DEVE exibir "Nenhuma transação encontrada."; se as transações ou as categorias falharem ao carregar, DEVE exibir "Não foi possível carregar as transações." no lugar das linhas.
- **FR-010**: O botão "Recarregar" do cabeçalho DEVE buscar de novo as transações e as categorias.
- **FR-011**: Com mais transações do que cabem na janela, só a lista DEVE rolar; o cabeçalho da página, com as suas ações, e os filtros DEVEM continuar à vista.
- **FR-012**: "Nova transação", no cabeçalho, DEVE abrir o diálogo "Nova transação" (salvo nos casos da FR-019), e "Editar", numa linha, DEVE abrir o diálogo "Editar transação", ambos com o tipo ("Entrada" ou "Saída", num grupo com o nome acessível "Tipo"), o "Valor" em reais e sem sinal (com o prefixo "R$" e o marcador "0,00" quando vazio), a "Data" com calendário, a "Categoria", escolhida entre as categorias cadastradas em ordem de nome, e a "Descrição" opcional, e com os botões "Cancelar" e "Salvar".
- **FR-013**: O diálogo de uma transação nova DEVE começar com "Saída", o valor vazio, a data de hoje (a do computador do usuário), a primeira categoria da lista e a descrição vazia; o de edição DEVE começar com os dados da transação: o tipo pelo sinal do valor, o valor sem sinal com vírgula e duas casas decimais (por exemplo, "186,42" e "8600,00"), a data, a categoria e a descrição.
- **FR-014**: O formulário DEVE exigir um valor feito só de algarismos, com até duas casas decimais separadas por vírgula ou ponto, diferente de zero e com até 13 algarismos na parte inteira ("Informe um valor válido"); uma data válida, escolhida no calendário ou digitada como dia/mês/ano, com o ano em quatro algarismos e com ou sem zeros à esquerda ("Informe uma data válida" para qualquer outro formato e para as datas inexistentes); e uma categoria ("Escolha uma categoria"). DEVE também limitar a descrição a 255 caracteres, com um contador no formato "N/255"; com algum campo inválido, "Salvar" DEVE apontar os erros e manter o diálogo aberto.
- **FR-015**: Ao salvar, a transação DEVE ser registrada com o valor negativo para "Saída" e positivo para "Entrada", com o dia escolhido como data e com a descrição sem os espaços das pontas, ou sem descrição quando ela estiver em branco.
- **FR-016**: Depois de "Salvar", com os campos válidos, o diálogo DEVE continuar aberto até a resposta da API, sem aceitar um segundo "Salvar", e fechar só quando ela aceitar; na recusa, DEVE continuar aberto com o que foi digitado e mostrar a mensagem (FR-018). "Cancelar", ou fechar o diálogo sem um "Salvar" em andamento, NÃO DEVE salvar nada nem mostrar mensagem. Durante a espera, "Salvar" DEVE mostrar um spinner, e nem um segundo "Salvar", nem "Cancelar", nem Esc, nem um clique fora DEVEM ter efeito; assim, nenhuma resposta chega com o diálogo já fechado ([salvar-fecha-antes-da-resposta](../../bugs/salvar-fecha-antes-da-resposta.md)). A regra é a mesma da página de categorias.
- **FR-017**: Um salvamento bem-sucedido DEVE mostrar "Transação criada." ou "Transação salva." por 3 segundos e recarregar a lista com os filtros e a ordenação em uso. Quando a transação salva não atende aos filtros em uso, e por isso não aparece na lista recarregada, a mensagem DEVE avisar isso, sem mudar os filtros. Desvio conhecido: hoje a mensagem não avisa (`save()` em `transactions-page.ts`); o texto final do aviso, na criação e na edição, fica para o bug que o corrigir.
- **FR-018**: Um salvamento recusado DEVE mostrar, por 5 segundos e com a ação "Fechar", a mensagem da API ou, quando ela não informar o motivo, "Não foi possível salvar a transação.", sem recarregar a lista.
- **FR-019**: Enquanto as categorias estiverem em falha, "Nova transação" NÃO DEVE abrir o diálogo e DEVE mostrar "Não foi possível carregar as categorias. Tente novamente.", por 5 segundos e com a ação "Fechar". Sem nenhuma categoria cadastrada, "Nova transação" NÃO DEVE abrir o diálogo e DEVE mostrar "Cadastre uma categoria antes de registrar uma transação.", com a ação "Ver categorias", que abre a página de categorias; e, até a primeira carga das categorias terminar, "Nova transação" DEVE ficar desabilitado. Desvio conhecido: hoje, sem categoria cadastrada ou antes de elas chegarem, o diálogo abre com a lista de categorias vazia e "Salvar" só mostra "Escolha uma categoria" (`openForm()` só trata o erro das categorias). A duração da mensagem com "Ver categorias" fica para o bug que corrigir isso.
- **FR-020**: "Excluir" DEVE excluir a transação na hora, sem pedir confirmação, recarregar a lista e mostrar "Transação excluída." com a ação "Desfazer" por 5 segundos. Um novo "Excluir" na mesma linha antes de a lista recarregar NÃO DEVE enviar outro pedido, e a página DEVE mostrar que a exclusão, ou a restauração (FR-021), está em andamento (spinner no "Excluir" da linha; barra de progresso sobre a lista na restauração).
- **FR-021**: "Desfazer" DEVE registrar de novo a transação excluída, com a mesma data, valor, categoria e descrição, mostrar "Transação restaurada." por 3 segundos e recarregar a lista; uma recusa DEVE ser tratada como em FR-018.
- **FR-022**: Uma exclusão recusada DEVE mostrar, por 5 segundos e com a ação "Fechar", a mensagem da API ou, sem motivo informado, "Não foi possível excluir a transação.", sem recarregar a lista.
- **FR-023**: Os filtros DEVEM começar ocultos, salvo quando o endereço traz um filtro (FR-028), e o botão "Exibir filtros"/"Ocultar filtros" do cabeçalho DEVE mostrá-los e ocultá-los; ocultá-los NÃO DEVE limpá-los: a lista continua filtrada e, ao exibi-los de novo, eles aparecem como estavam.
- **FR-024**: A página DEVE oferecer os filtros "Descrição" (busca por parte da descrição, sem diferenciar maiúsculas de minúsculas nem acentos), "Tipo" ("Todos", "Entradas" ou "Saídas"), "Categoria" ("Todas" ou uma das categorias, em ordem de nome) e "Mês" (escolhido num calendário de meses, exibido como MM/aaaa, e "Todos os meses" quando vazio), e DEVE mostrar só as transações que atendem a todos os filtros preenchidos. No "Mês", escolher um dia na visão de dias, aberta pelo botão do ano, DEVE aplicar o mês daquele dia, com o "Limpar mês" à vista, e o campo e a lista DEVEM sempre concordar; um dia do mês já aplicado não muda nada (FR-031). Desvio conhecido, deduzido do código e ainda não reproduzido: `shared/month-field` só trata `monthSelected`, então escolher um dia talvez mude o texto do campo sem mudar o filtro. Se a reprodução não o confirmar, a nota sai; a correção, no campo compartilhado, vale também para categorias e relatórios.
- **FR-025**: A busca por descrição DEVE ser aplicada depois de uma pausa de 300 ms na digitação, ou assim que o usuário sai do campo; os outros filtros DEVEM ser aplicados assim que escolhidos.
- **FR-026**: Cada filtro preenchido DEVE oferecer um botão que o limpa ("Limpar descrição", "Limpar tipo", "Limpar categoria", "Limpar mês"), visível só enquanto o filtro está preenchido, e limpar o tipo ou a categoria NÃO DEVE abrir a lista de opções do filtro.
- **FR-027**: Um menu de ordenação no cabeçalho DEVE oferecer "Mais recentes primeiro" (o padrão), "Mais antigos primeiro", "Descrição (A–Z)", "Descrição (Z–A)", "Categoria (A–Z)", "Categoria (Z–A)", "Maior valor primeiro" e "Menor valor primeiro", com a opção em uso marcada no menu e nomeada no rótulo acessível e na dica do botão ("Ordenar: Mais recentes primeiro"); trocar a ordenação DEVE manter os filtros, e mudar os filtros DEVE manter a ordenação.
- **FR-028**: A página DEVE aceitar no endereço uma categoria (`?categoryId=<id>`) e um mês (`?month=YYYY-MM`), juntos ou separados, e abrir com os filtros à vista e preenchidos com eles. A categoria vem do link da página de categorias, que DEVE levar também o mês escolhido nela (hoje não leva: desvio conhecido no FR-004 da [001-categorias](../001-categorias/spec.md)), e o mês vem também do painel de relatórios ([003-relatorios](../003-relatorios/spec.md)).
- **FR-029**: Um mês no endereço fora do formato YYYY-MM (como `setembro`, `2026-9` ou `2026-09-01`) ou com um mês inexistente (como `2026-13` ou `2026-00`) DEVE ser ignorado, como se o endereço não trouxesse mês.
- **FR-030**: Os botões que só mostram um ícone DEVEM ter o nome da ação para leitores de tela ("Recarregar", "Exibir filtros"/"Ocultar filtros", "Ordenar: …", "Editar", "Excluir" e os "Limpar …" dos filtros), e os do cabeçalho e das linhas DEVEM mostrá-lo também como dica; os "Limpar …" dos filtros ficam sem dica. Os nomes acessíveis dos calendários dos campos "Data" e "Mês" DEVEM estar em português (por exemplo, "Abrir calendário"), e vale para todos os calendários da aplicação.
- **FR-031**: A filtragem e a ordenação DEVEM acontecer na fonte dos dados (a API), com uma única nova consulta da lista a cada mudança de filtro ou de ordenação; as categorias DEVEM ser buscadas só ao abrir a página e em "Recarregar". Escolher de novo a ordenação em uso, ou o mesmo mês, NÃO DEVE refazer a consulta, e a lista DEVE ficar como está; da mesma forma, a busca por descrição NÃO DEVE refazer a consulta quando o texto aplicado não mudou. A comparação por conteúdo fica no estado de cada página (filtros e ordenação), e não no menu de ordenação nem no campo "Mês" compartilhados.
- **FR-032**: Descrições, nomes de categoria e mensagens da API DEVEM ser exibidos como texto, nunca interpretados como marcação.

## Fluxo e estados

Identidade visual em [`front/docs/design.md`](../../design.md). A lista, o diálogo e os filtros seguem os cenários acima; os estados são: carregando (indicador no lugar das linhas), vazio, erro (com "Recarregar") e recarga (linhas mantidas). As mensagens (snack bars) de sucesso duram 3 segundos, as de erro e a da exclusão, 5; as da API são sempre em português, e a recusa automática de um pedido malformado, sem mensagem, cai na mensagem padrão. Filtros e ordenação valem enquanto a página está aberta: voltar a ela depois de ir a outra página começa sem filtros e com "Mais recentes primeiro", salvo os do endereço. A página não soma valores (totais ficam nos relatórios), usa sempre reais e é para navegadores desktop, sem layout para telas pequenas. A acessibilidade é a do Angular Material: o teclado é o dos componentes (foco preso no diálogo e devolvido ao fechá-lo, Enter salva), as mensagens são anunciadas, mas os estados da lista não, e o vermelho das saídas usa a cor de erro do tema, com o sinal negativo como pista adicional.

## Critérios de sucesso

- **SC-001**: Ao abrir a aplicação, o usuário vê as suas transações, das mais recentes para as mais antigas, sem nenhuma ação além de abrir o endereço.
- **SC-002**: O usuário registra ou corrige uma transação com uma única abertura do diálogo e um "Salvar" e, quando ela atende aos filtros em uso, a vê na lista em seguida, sem recarregar a página; quando não atende, a mensagem de sucesso o avisa disso (hoje não avisa; ver FR-017).
- **SC-003**: Em 100% das linhas, o usuário distingue uma entrada de uma saída pelo sinal e pela cor do valor, sem abrir a transação; e, em 100% das linhas cuja categoria está entre as carregadas, reconhece a categoria pelo nome e pela cor.
- **SC-004**: Uma exclusão feita por engano é desfeita com um único clique, em até 5 segundos, enquanto a mensagem dela está à vista, e a transação volta com a mesma data, valor, categoria e descrição.
- **SC-005**: Vindo da página de categorias ou do painel de relatórios, o usuário vê as transações daquela categoria ou daquele mês com um único clique, sem escolher filtros à mão.
- **SC-006**: 100% das falhas de carregamento, de salvamento e de exclusão mostram uma mensagem ao usuário, que é a da API ou uma mensagem padrão, e nenhuma mostra detalhes técnicos, como o código de status ou a resposta bruta da API.
- **SC-007**: Abrir a página faz uma única consulta de transações e uma de categorias; cada mudança de filtro ou de ordenação faz uma única nova consulta de transações, sem buscar as categorias de novo; escolher de novo a ordenação em uso, ou o mesmo mês, não faz nenhuma consulta; e digitar uma busca faz no máximo uma consulta por pausa de 300 ms na digitação, e não uma por tecla, e nenhuma quando o texto aplicado não muda. Não há meta de tempo (uso pessoal, centenas de transações por mês); a falta de paginação fica aceita até uma medição mostrar lentidão.
- **SC-008**: Uma descrição, um nome de categoria ou uma mensagem da API com marcação (por exemplo, `<b>teste</b>`) aparece literalmente, como texto, em 100% dos lugares da página: a célula "Descrição" e a etiqueta da categoria na lista; as opções e o valor escolhido do filtro "Categoria" e do campo "Categoria" do formulário; e as mensagens (snack bars).

## Fora de escopo

O back; um indicador de filtro em uso com os filtros ocultos (FR-023); melhorias de acessibilidade (teclado, anúncio dos estados da lista, prazo do "Desfazer", contraste do vermelho das saídas), numa feature própria junto com a 002; paginação; totais e comparações; quem pode ver ou mudar as transações (aplicação de um único usuário).

## Alteração de 2026-11-16: paginação

A API passou a devolver as listas de transações e de categorias em páginas ([back 002](../../../../back/docs/features/002-transacoes/spec.md), contrato 3.0.0; [back 001](../../../../back/docs/features/001-categorias/spec.md), contrato 2.0.0). A página de transações adota a paginação do front ([005](../005-paginacao/spec.md)). Esta alteração substitui "todas de uma vez, sem paginação" no FR-003, "paginação" em "Fora de escopo" e a última frase do SC-007.

- **FR-033**: A lista de transações DEVE ser paginada conforme a [005](../005-paginacao/spec.md). Os filtros do endereço (`categoryId`, `accountId`, `month`) continuam valendo e convivem com `page` e `pageSize`.
- **FR-034**: As categorias da página de transações (o filtro "Categoria", o campo "Categoria" do formulário e a etiqueta de cada linha) DEVEM ser a lista completa da [005](../005-paginacao/spec.md) (FR-011), em ordem de nome. Uma falha dela DEVE ser tratada como a das categorias hoje (FR-009 e FR-019).
- **SC-009**: Abrir a página faz uma consulta de transações e ⌈C/100⌉ consultas de categorias (uma só com até 100 categorias). Mudar de página, de tamanho, de filtro ou de ordenação faz uma única consulta de transações, sem buscar as categorias de novo.

## Alteração de 2026-12-18: rolagem infinita, seleção e ordenação por coluna

A lista de transações adota o padrão de listas da [005](../005-paginacao/spec.md) (alteração de 2026-12-18), e a API passou a ordenar as transações pelo nome da conta ([back 002, FR-024](../../../../back/docs/features/002-transacoes/spec.md), contrato 3.1.0). Esta alteração substitui a paginação (FR-033: `page` e `pageSize` saem do endereço), o botão de filtros (FR-023, o cenário 17, o "filtros ocultos" do cenário 23 e o "Exibir filtros"/"Ocultar filtros" do FR-030), o menu de ordenação (FR-027, o cenário 19 e o "Ordenar: …" do FR-030) e a frase de "mudar de página, de tamanho" do SC-009, que o SC-010 substitui. Os filtros, os parâmetros `categoryId`, `accountId` e `month` do endereço e a divisória entre datas continuam como estão.

- **FR-035**: A lista de transações DEVE seguir a rolagem infinita, a seleção, a ordenação por coluna, os filtros à vista, o cabeçalho fixo e o contador da [005](../005-paginacao/spec.md) (FR-014 a FR-030). As colunas ordenáveis são "Data" (o padrão, das mais recentes para as mais antigas), "Descrição", "Categoria", "Conta" e "Valor" (do maior para o menor); o contador conta "transações" ("1 transação"); e o checkbox de cada linha se chama "Selecionar <descrição> de <dd/mm/aaaa>", ou "Selecionar transação de <dd/mm/aaaa>" quando não há descrição.
- **SC-010**: Abrir a página faz uma consulta de transações (o primeiro lote, de até 50) e as consultas das listas completas de categorias e contas (SC-009). Carregar um lote, mudar um filtro ou mudar a ordenação faz uma única consulta de transações, sem buscar as categorias e as contas de novo.

## Alteração de 2026-12-22: exclusão em massa

As transações selecionadas na lista (FR-035) passam a poder ser excluídas de uma vez, pela exclusão em massa que a API já oferece ([`back/docs/api.md`](../../../../back/docs/api.md), contrato de transações 3.3.0): até 2.000 por pedido, tudo ou nada, ignorando as que já não existem e informando quantas excluiu. Esta alteração não muda o back, nem o "Excluir" de cada linha (FR-020 a FR-022), que continua sem confirmação e com "Desfazer".

### Cenários

Exemplos com 120 transações que atendem aos filtros, 50 delas carregadas.

24. **Botão**: sem nada selecionado, o cabeçalho é o de hoje. Ao marcar 3 linhas, "Excluir 3" aparece antes das outras ações; desmarcá-las o tira.
25. **Excluir**: "Excluir 3" abre "Excluir 3 transações?", com "Esta ação não pode ser desfeita.", "Cancelar" e "Excluir". Confirmar exclui as 3, fecha o diálogo, mostra "3 transações excluídas.", limpa a seleção e recarrega a lista, que passa a "117 transações".
26. **Desistir**: "Cancelar", Esc ou um clique fora fecham o diálogo sem excluir nada, e a seleção continua como estava.
27. **Todas, inclusive as não carregadas**: com "Selecionar todas as 120" e uma linha desmarcada, "Excluir 119" exclui as 119 que atendem aos filtros, e só a desmarcada fica. As transações fora dos filtros não são tocadas.
28. **Acima do limite**: com 2.001 ou mais selecionadas, o botão fica desabilitado, com "Selecione até 2.000 para excluir." ao lado. Desmarcar até restarem 2.000 o habilita.
29. **Já excluídas em outra janela**: das 3 selecionadas, uma já não existe: a mensagem é "2 transações excluídas.". Se nenhuma existe mais: "As transações selecionadas já não existiam.". Nos dois casos, a seleção é limpa e a lista recarrega.
30. **Falha ao excluir**: com a API recusando ou fora do ar, o diálogo continua aberto, a mensagem de erro aparece, e a seleção e a lista ficam como estavam. Confirmar de novo tenta de novo; "Cancelar" fecha o diálogo e recarrega a lista, porque a exclusão pode ter acontecido sem a resposta chegar.
31. **Falha ao preparar**: se a busca das não carregadas falha, o diálogo não abre, aparece "Não foi possível carregar as transações selecionadas.", e a seleção continua.
32. **Lista mudou na preparação**: com "Selecionar todas as 120" e uma desmarcada, outra janela importa 41 transações que atendem aos filtros antes do clique em "Excluir 119". O diálogo pergunta "Excluir 160 transações?" e avisa "A lista mudou: eram 119 selecionadas.".
33. **Desmarcada que sai de vista**: com todas selecionadas, o usuário desmarca uma transação e a edita para uma data antiga, que a leva para depois das linhas carregadas. Ela continua desmarcada e não é excluída.

**Casos-limite**
- Uma linha carregada vale como o usuário a viu: se outra janela a editou e ela já não atende aos filtros, ela é excluída mesmo assim, porque foi marcada. Só a preparação consulta a API de novo.
- Se a lista mudar em outra janela, a quantidade do diálogo, e não a do botão, é a que vale: ela conta as transações que serão de fato pedidas. Uma transação que passe a atender aos filtros depois de o diálogo abrir não é excluída.
- Se a lista mudar durante a própria preparação, uma transação pode não ser identificada, como entre os lotes da [005](../005-paginacao/spec.md): ela não é contada nem excluída, e continua na lista. Se, na mesma leitura, outra janela excluir uma transação e incluir outra, a contagem não acusa a mudança, e uma desmarcada não carregada que tenha sido pulada volta a contar como selecionada; ela só seria excluída se o usuário desistisse e pedisse a exclusão de novo. O caso é aceito.
- Sair da página pelo navegador com o diálogo aberto o fecha sem excluir; com o pedido já enviado, ele segue, e a mensagem do resultado aparece na página em que o usuário estiver. Fechar a aba não avisa nada.
- O diálogo não tem tempo máximo de espera, como o "Salvar".
- Com todas selecionadas, uma transação excluída pela linha e trazida de volta por "Desfazer" volta marcada (FR-024 da 005) e entra na exclusão em massa seguinte.
- O botão usa o total da última resposta, como o contador; se outra janela mudou a lista, "Recarregar" o corrige. A exceção é uma desmarcada que saiu da lista sem a página saber: até a lista inteira ser lida, o botão pode mostrar menos do que está selecionado (FR-032 da 005). O número do diálogo é sempre o exato.
- Se a exclusão dá certo e a recarga falha, a mensagem de sucesso aparece do mesmo jeito, a seleção já está limpa e a lista mostra o seu erro.
- A resposta pode se perder depois de a API excluir. A tela mostra a falha, e confirmar de novo é seguro: a API responde que não havia mais nada a excluir (cenário 29).

### Requisitos

- **FR-036**: Com ao menos uma transação selecionada, o cabeçalho da página DEVE mostrar, antes das outras ações, o botão "Excluir <N>", em que N é a quantidade selecionada do contador, com o nome acessível "Excluir <N> selecionadas" ("Excluir 1 selecionada"). Sem seleção, ou enquanto o contador da lista não aparece (primeira carga, lista vazia ou erro), o botão NÃO DEVE aparecer; durante uma recarga, DEVE ficar desabilitado.
- **FR-037**: A exclusão em massa DEVE abranger exatamente as transações selecionadas, inclusive as não carregadas quando todas foram selecionadas pelo cabeçalho da tabela (FR-023 e FR-024 da [005](../005-paginacao/spec.md)), menos as desmarcadas. As não carregadas são as que atendem aos filtros em uso no momento da preparação (FR-039), cada uma contada uma vez; as carregadas valem como estão na tela. Uma transação desmarcada NÃO DEVE ser excluída, mesmo que uma recarga a deixe fora das linhas carregadas (FR-032 da 005).
- **FR-038**: Acima de 2.000 selecionadas, o botão DEVE ficar desabilitado, com o motivo à vista ao lado dele e associado a ele para leitores de tela: "Selecione até 2.000 para excluir.". Se a quantidade só passar do limite na preparação (FR-039), o diálogo NÃO DEVE abrir, e a mesma frase DEVE aparecer como mensagem de erro, por 5 segundos e com "Fechar", mantendo a seleção.
- **FR-039**: Quando todas foram selecionadas pelo cabeçalho da tabela e a lista não está inteira carregada, qualquer que seja a quantidade no botão, a página DEVE identificar as selecionadas na API antes de abrir o diálogo, com o botão mostrando o andamento e sem aceitar outro clique. Uma falha DEVE mostrar "Não foi possível carregar as transações selecionadas.", por 5 segundos e com "Fechar", sem abrir o diálogo e mantendo a seleção. Mudar a seleção, um filtro ou a ordenação, usar outra ação da página ("Recarregar", "Importar", "Nova transação", "Editar" ou "Excluir" de uma linha, ou "Desfazer"), uma recarga da lista, qualquer que seja a origem, ou sair da página DEVE cancelar a preparação, sem abrir o diálogo. O andamento DEVE ser anunciado a leitores de tela. Se não sobrar nenhuma a excluir, o diálogo NÃO DEVE abrir, e a página DEVE mostrar "As transações selecionadas já não estão na lista." por 5 segundos e com "Fechar", limpar a seleção, recarregar a lista e levar o foco a "Recarregar".
- **FR-040**: Nada DEVE ser excluído sem confirmação, num diálogo com o título "Excluir <N> transações?" ("Excluir 1 transação?"), em que N é a quantidade que será pedida, o texto "Esta ação não pode ser desfeita." e os botões "Cancelar", com o foco inicial, e "Excluir". Quando N difere de M, a quantidade que o botão mostrava no momento do clique, o diálogo DEVE avisar: "A lista mudou: eram <M> selecionadas." ("era 1 selecionada"). "Cancelar", Esc e um clique fora DEVEM fechar o diálogo sem excluir e sem mudar a seleção (depois de uma falha, FR-043).
- **FR-041**: Confirmada, a exclusão DEVE ir à API num único pedido. Até a resposta, o diálogo DEVE continuar aberto, com "Excluir" mostrando um spinner, e nem os botões, nem Esc, nem um clique fora DEVEM ter efeito, como no "Salvar" (FR-016).
- **FR-042**: Quando a API aceita, o diálogo DEVE fechar, a seleção DEVE ser limpa, inclusive a de "todas", a lista DEVE recarregar com os filtros e a ordenação em uso, e DEVE aparecer por 3 segundos, sem "Desfazer", a quantidade que a API informou: "<N> transações excluídas." ou "1 transação excluída.". Com zero, a mensagem é "As transações selecionadas já não existiam.". O foco DEVE ir para "Recarregar", porque o botão que abriu o diálogo deixa de existir.
- **FR-043**: Quando a API recusa ou não responde, o diálogo DEVE continuar aberto, pronto para tentar de novo, e a página DEVE mostrar, por 5 segundos e com "Fechar", a mensagem da API ou, sem motivo informado, "Não foi possível excluir as transações.", sem limpar a seleção nem recarregar a lista. Confirmar de novo DEVE pedir as mesmas transações, sem nova preparação. Fechar o diálogo depois de uma falha DEVE recarregar a lista, mantendo a seleção das que voltarem.
- **FR-044**: As quantidades no botão, no diálogo e nas mensagens DEVEM usar a formatação pt-BR ("2.000").

### Critérios de sucesso

- **SC-011**: O usuário exclui de 1 a 2.000 transações selecionadas com dois cliques, "Excluir <N>" e a confirmação.
- **SC-012**: Sem preparação (FR-039), a exclusão faz um único pedido além da recarga da lista. A preparação, quando há, faz no máximo ⌈T/100⌉ consultas, em que T é o total da lista.
- **SC-013**: Com 2.000 selecionadas e só 50 carregadas, o diálogo abre em até 2 s depois do clique, no ambiente local de desenvolvimento.
- **SC-014**: Em 100% dos casos, o conjunto excluído é o que o diálogo contou, menos as que já não existiam: nenhuma desmarcada, nenhuma não carregada fora dos filtros e nenhuma surgida depois da preparação é excluída.

### Fora de escopo

"Desfazer" na exclusão em massa; excluir mais de 2.000 de uma vez; outras ações em massa, como trocar a categoria ou a conta; excluir em massa categorias ou contas; mostrar no diálogo a soma ou a lista das transações.

## Alteração de 2026-12-25: descrição obrigatória e data como dia

A API passou a exigir a descrição de toda transação e a devolver a data só como o dia ([`back/docs/api.md`](../../../../back/docs/api.md), contrato de transações 5.0.0). As transações antigas sem descrição receberam o nome da categoria delas. O formulário passa a exigir a descrição, e a página deixa de tratar a transação sem descrição, que não existe mais.

Esta alteração substitui: no cenário 6, o exemplo da descrição em branco; nos casos-limite, "célula vazia, e nunca aparece numa busca por descrição", "e só espaços vira "sem descrição"" e a posição das transações sem descrição na ordenação; no FR-012, a "Descrição" opcional; no FR-015, "ou sem descrição quando ela estiver em branco"; e, no FR-035, o nome do checkbox de uma transação sem descrição. O resto continua valendo.

### Cenários

34. **Registrar sem descrição**: "Salvar" com a descrição vazia ou só com espaços não envia nada, mantém o diálogo aberto e mostra "Informe uma descrição" no campo. Digitada a descrição, o erro sai, e "Salvar" registra.
35. **Apagar a descrição**: em "Editar transação", apagar a descrição e salvar é recusado do mesmo jeito; "Cancelar" deixa a transação como estava.
36. **Transação antiga**: uma transação que não tinha descrição aparece com o nome da categoria na coluna "Descrição", e é buscada, ordenada e editada como as outras.
37. **Outro fuso**: com o computador em São Paulo, em UTC ou em Tóquio, uma transação de 24/09/2026 aparece como 24/09/2026 na lista e em "Editar transação", e salvá-la sem mexer na data a mantém nesse dia.

**Casos-limite**
- A descrição que veio do nome da categoria é uma descrição comum: renomear a categoria, ou trocar a da transação, não a muda.
- "Desfazer" uma exclusão recria a transação com a data que a API tinha devolvido (FR-021).
- Numa transação nova, o erro só aparece depois de a pessoa passar pelo campo ou tentar salvar, como nos outros campos. Enquanto aparece, ele toma o lugar do contador "N/255".

### Requisitos

- **FR-045**: O formulário DEVE exigir a descrição, com o campo marcado como obrigatório, como os outros. Vazia ou só com espaços, inclusive o não separável, "Salvar" DEVE mostrar "Informe uma descrição" no campo e seguir o FR-014: nada é enviado, e o diálogo continua aberto.
- **FR-046**: A data DEVE ir à API só como o dia escolhido. A lista e o formulário DEVEM mostrar o dia que a API devolve, em qualquer fuso (FR-004), venha a data com ou sem hora.
- **FR-047**: O checkbox de cada linha DEVE se chamar sempre "Selecionar <descrição> de <dd/mm/aaaa>".

### Critérios de sucesso

- **SC-015**: 100% das transações registradas ou corrigidas pela página têm descrição, e nenhum "Salvar" sem ela chega à API.
- **SC-016**: Com o computador em America/Sao_Paulo, em UTC e em Asia/Tokyo, o dia na lista, no formulário e no que vai à API é o mesmo em 100% das transações.

### Fora de escopo

Sugerir uma descrição, pela categoria ou pelas transações anteriores; distinguir na lista as descrições que vieram do nome da categoria; e levar o foco ao primeiro campo com erro.
