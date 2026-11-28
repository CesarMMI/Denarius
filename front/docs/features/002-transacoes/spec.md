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
