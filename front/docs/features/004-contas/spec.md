# Contas

## Objetivo

Uma conta é onde o dinheiro está (conta corrente, carteira, poupança), e toda transação pertence a uma. O usuário abre `/accounts` pelo menu e vê cada conta na sua cor, com o saldo de hoje, o saldo ao fim do mês e o movimento do mês. Na mesma página, ele busca, filtra e ordena a lista e cria, edita e exclui contas. Excluir uma conta sem transações tem "Desfazer". Excluir uma com transações pede uma escolha, sem volta: movê-las para outra conta ou excluí-las junto. Na página de transações, ele escolhe a conta de cada transação, vê a conta em cada linha e filtra a lista por conta.

A página consome a API de contas ([contrato](../../../../back/docs/features/004-contas/contracts/accounts-api.yaml), [`back/docs/api.md`](../../../../back/docs/api.md)). A rolagem infinita, a seleção, a ordenação pelas colunas, os filtros à vista e o contador são os das listas do front ([005](../005-paginacao/spec.md)). O que é igual à página de categorias está na [001](../001-categorias/spec.md), e aqui só a citação. A atualização da página quando termina uma mudança pedida em outra tela está na [002](../002-transacoes/spec.md) (FR-048 a FR-051).

Os cenários, os requisitos e os critérios têm número fixo: os que faltam deixaram de valer (`plan.md`, "Alteração de 2026-12-29").

## Cenários

### Página de contas

- **1. Abrir**: ao escolher "Contas" no menu, a página abre em `/accounts`, com o item marcado e o mês atual no campo "Mês". Cada linha mostra o nome num rótulo na cor da conta, o "Saldo atual", o "Saldo no fim do mês" e o "Movimento do mês", em BRL. Um saldo negativo aparece em vermelho, e um movimento positivo, em verde. A lista vem em ordem de nome A–Z.
- **2. Mês**: escolher outro mês recarrega a lista com o saldo no fim daquele mês e o movimento dele. O "Saldo atual" não muda, porque é sempre o de hoje. Num mês passado, o saldo no fim do mês é o saldo com que a conta fechou. No mês atual, ele inclui as transações futuras do mês. Depois de abrir o "Movimento do mês" de uma conta, "Voltar" traz a lista de volta naquele mês.
- **3. Estados da lista**: enquanto carrega sem linhas, aparece um indicador. Sem contas, "Nenhuma conta encontrada.". Com falha, "Não foi possível carregar as contas.", e "Recarregar" busca a lista de novo.
- **4. Criar e editar**: "Nova conta" abre o diálogo com "Nome" vazio, o contador "0/100" e a primeira cor da paleta. "Salvar" mostra "Conta criada." e atualiza a lista, e a conta nova aparece com os saldos zerados. "Editar" abre "Editar conta" com o nome e a cor, e "Salvar" mostra "Conta salva.". Não há campo de saldo. Sem nome, ou com um nome só de espaços, o diálogo continua aberto e mostra "Informe um nome".
- **5. Recusa ao salvar**: a página mostra a mensagem da API, ou "Não foi possível salvar a conta.", com "Fechar".
- **6. Excluir uma conta sem transações**: "Excluir" a exclui na hora, sem confirmação, e mostra `Conta "Carteira" excluída.` por 10 s com "Desfazer". "Desfazer" cria de novo a conta com o mesmo nome e a mesma cor e mostra `Conta "Carteira" restaurada.`.
- **15. Excluir e mover as transações**: "Excluir" na conta "Carteira", com 1.234 transações, abre "Excluir a conta Carteira?", com "Mover para outra conta" já marcada. Com "Banco" no campo "Conta de destino", "Mover e excluir" passa as transações para "Banco", e a página mostra "Conta excluída. Transações movidas para Banco.". Os três saldos de "Banco" passam a incluir as transações movidas. Os relatórios não mudam, porque não separam as contas, e por isso não há aviso nesta opção.
- **16. Excluir junto**: com "Excluir as transações também", o diálogo avisa "O saldo desta conta deixa de existir, e os relatórios mudam, também os de meses passados.". "Excluir tudo" exclui a conta e as transações, e a página mostra "Conta e transações excluídas.".
- **8. Buscar, filtrar, ordenar**: "Nome" busca por parte do nome. "Transações" filtra por "Todas", "Com transações" ou "Sem transações". "Saldo no fim do mês" filtra por "Todos", "Positivo", "Negativo" ou "Zero". Clicar no cabeçalho de "Nome" ou de um dos três saldos ordena por ele.
- **9. Ir às transações**: o "Movimento do mês" de cada conta é um link para `/transactions?accountId=<id>&month=YYYY-MM`, com o mês escolhido.

### Página de transações

- **10. Coluna "Conta"**: cada linha mostra a conta num rótulo na cor dela, entre "Categoria" e "Valor".
- **11. Formulário**: o diálogo tem o campo obrigatório "Conta", depois de "Categoria", com as contas em ordem de nome. Numa transação nova, o campo começa com a conta do filtro em uso ou, sem filtro, com a primeira conta. Na edição, ele começa com a conta da transação, e trocar a conta move a transação. Sem conta escolhida, o campo mostra "Escolha uma conta".
- **12. Sem contas**: com as contas em falha, "Nova transação" mostra "Não foi possível carregar as contas. Tente novamente.". Sem nenhuma conta cadastrada, mostra "Cadastre uma conta antes de registrar uma transação." com a ação "Ver contas". Nos dois casos, o diálogo não abre.
- **13. Filtro "Conta"**: um filtro com "Todas" ou uma das contas, que se combina com os outros e tem o seu "Limpar conta". O endereço aceita `?accountId=<id>`, junto com os outros filtros, e então a página abre com o filtro preenchido.
- **14. Desfazer**: restaurar uma transação excluída a recria na mesma conta.

**Casos-limite**
- O nome da conta segue as regras do nome da categoria: até 100 caracteres, espaços das pontas removidos pela API, e nome só com espaços recusado no próprio campo. A cor também segue as da categoria. Nomes e mensagens da API aparecem como texto, nunca como marcação.
- Uma transação cuja conta não está entre as carregadas, por ter sido criada em outra janela, aparece sem rótulo na coluna "Conta" até "Recarregar", como a categoria.
- Um `accountId` malformado no endereço mostra "Não foi possível carregar as transações.". Um id bem formado de uma conta que não existe traz a lista vazia.
- Os filtros, o mês e a ordenação ficam no endereço, menos o "Nome" ([007](../007-navegacao/spec.md), FR-003 a FR-007): "Voltar" e recarregar a página os devolvem, e escolher "Contas" no menu começa no mês atual, sem filtros e na ordem padrão.
- Duas contas podem ter o mesmo nome e a mesma cor. Nesse caso, elas só se distinguem pelos saldos.
- A "Conta principal", criada pela migration do back para as transações que já existiam, é uma conta comum: pode ser renomeada e excluída como as outras.

## Requisitos

### Lista

- **FR-001**: A aplicação DEVE oferecer a página de contas em `/accounts`, com o título "Contas" e o item "Contas" no menu, depois de "Categorias", marcado enquanto a página está aberta. A página DEVE ser carregada só quando aberta.
- **FR-002**: A página DEVE listar as contas na ordem da API, numa tabela com as colunas "Nome" (rótulo na cor da conta, com as mesmas regras de contraste das categorias), "Saldo atual", "Saldo no fim do mês" e "Movimento do mês", em BRL com formatação pt-BR, os dois primeiros nas cores de um saldo e o último nas de um movimento ([008](../008-novo-visual/spec.md), FR-006 e FR-007), e com as ações "Editar" e "Excluir".
- **FR-019**: A lista de contas DEVE seguir a rolagem infinita, a seleção, a ordenação por coluna, os filtros à vista, o cabeçalho fixo e o contador da [005](../005-paginacao/spec.md) (FR-014 a FR-030 e FR-032). As colunas ordenáveis são "Nome" (o padrão, de A a Z), "Saldo atual", "Saldo no fim do mês" e "Movimento do mês"; o contador conta "contas" ("1 conta"); e o checkbox de cada linha se chama "Selecionar <nome>". O "Mês" conta como filtro: mudá-lo volta ao topo e limpa a seleção.
- **FR-007**: O "Movimento do mês" de cada conta DEVE ser um link para `/transactions?accountId=<id>&month=YYYY-MM`, com o mês em uso.
- **FR-015**: Os botões só com ícone DEVEM ter nome acessível, como nas outras páginas ("Recarregar", "Editar", "Excluir", "Limpar nome", "Limpar transações", "Limpar saldo no fim do mês" e, na página de transações, "Limpar conta").

### Mês e filtros

- **FR-003**: O campo "Mês" DEVE começar no mês do endereço (`/accounts?month=YYYY-MM`) ou, sem ele, no mês atual, estar sempre preenchido e não oferecer "Limpar". Mudar o mês DEVE recarregar a lista com os saldos daquele mês. O "Saldo atual" é sempre o de hoje.
- **FR-005**: Os filtros DEVEM ser "Nome" (parte do nome, sem diferenciar maiúsculas nem acentos, aplicado depois de uma pausa de 300 ms ou ao sair do campo), "Transações" ("Todas", "Com transações", "Sem transações": transações de qualquer data) e "Saldo no fim do mês" ("Todos", "Positivo", "Negativo", "Zero"). Cada um deles, quando preenchido, DEVE ter o seu botão "Limpar …". A filtragem DEVE ser feita pela API.
- **FR-008**: Escolher de novo o mesmo mês, ou terminar de digitar com o nome já aplicado, NÃO DEVE refazer a consulta, como nas outras páginas.

### Criar, editar e excluir

- **FR-004**: A página DEVE ter os estados da lista, o "Recarregar", o diálogo de criar e editar (nome obrigatório com contador "N/100", paleta e "Cor personalizada"), as mensagens, a exclusão com "Desfazer" e o tratamento das recusas da API iguais aos da página de categorias ([001](../001-categorias/spec.md), FR-006 a FR-014, FR-040, FR-042 e FR-043), com os textos trocados para conta ("Nova conta", "Editar conta", "Conta criada.", "Conta salva.", `Conta "<nome>" excluída.`, `Conta "<nome>" restaurada.`, `Não foi possível restaurar a conta "<nome>".`, "Não foi possível salvar a conta." e "Não foi possível excluir a conta."). O diálogo NÃO DEVE ter campo de saldo.
- **FR-020**: A exclusão de uma conta DEVE seguir as regras da exclusão de uma categoria com transações ([001](../001-categorias/spec.md), FR-027 a FR-034, com os cenários 11 a 19 e os casos-limite deles), com os textos trocados para conta: "Excluir a conta <nome>?", "Esta conta tem N transações, somando todos os meses.", "Mover para outra conta", "Conta de destino", "Escolha uma conta de destino", "Não há outra conta para onde mover as transações.", "Conta excluída. Transações movidas para <destino>.", "Conta e transações excluídas.", "Não foi possível buscar as transações da conta. Tente novamente.", "A conta já tinha sido excluída. Confira as transações.", o endereço `/transactions?accountId=<id>` e o aviso do cenário 16. "Mover para outra conta" não tem aviso.

### Página de transações

- **FR-009**: A lista de transações DEVE ter a coluna "Conta", entre "Categoria" e "Valor", com o nome da conta num rótulo na cor dela.
- **FR-010**: O diálogo de transação DEVE ter o campo obrigatório "Conta", depois de "Categoria", com as contas em ordem de nome ("Escolha uma conta" quando vazio). Numa transação nova, o campo DEVE começar com a conta do filtro em uso ou, sem ele, com a primeira conta. Na edição, DEVE começar com a conta da transação. Salvar DEVE enviar o `accountId`.
- **FR-011**: "Nova transação" NÃO DEVE abrir o diálogo enquanto as contas estiverem em falha ("Não foi possível carregar as contas. Tente novamente.", 5 s, "Fechar") ou quando não houver nenhuma conta ("Cadastre uma conta antes de registrar uma transação.", com a ação "Ver contas", que abre `/accounts`). Até a primeira carga das contas terminar, "Nova transação" DEVE ficar desabilitado, para não confundir uma lista ainda vazia com "nenhuma conta".
- **FR-012**: A página de transações DEVE ter o filtro "Conta" ("Todas" ou uma das contas, em ordem de nome), com "Limpar conta", e DEVE aceitar `?accountId=<id>` no endereço, junto com `categoryId` e `month`, abrindo com o filtro preenchido.
- **FR-013**: "Desfazer" uma exclusão de transação DEVE recriá-la com a mesma conta, além da mesma data, valor, categoria e descrição.
- **FR-014**: A página de transações DEVE buscar as contas só ao abrir, em "Recarregar", na atualização do FR-048 e na recusa do FR-053 da [002](../002-transacoes/spec.md). Uma falha das contas DEVE ser tratada como a das categorias: "Não foi possível carregar as transações.".
- **FR-017**: As contas da página de transações (o filtro "Conta", o campo "Conta" do formulário e a etiqueta de cada linha) DEVEM ser a lista completa da [005](../005-paginacao/spec.md) (FR-011), em ordem de nome. Uma falha dela segue o FR-011 e o FR-014, e "Nova transação" fica desabilitado até ela chegar.

## Critérios de sucesso

- **SC-001**: 100% das tentativas válidas de criar, editar e restaurar uma transação são aceitas pela API, porque o front envia a conta.
- **SC-002**: A partir de qualquer página, o usuário chega aos saldos das contas com um clique no menu, e 100% das contas que a API devolve aparecem com os três saldos.
- **SC-003**: Da lista de contas, o usuário chega às transações de uma conta naquele mês com um clique.
- **SC-004**: Criar uma conta leva três ações a partir da lista ("Nova conta", digitar o nome e "Salvar"), porque a cor já vem escolhida.
- **SC-006**: Abrir a página de contas faz uma única consulta. Cada mudança de filtro, de ordenação ou de mês faz uma única nova consulta. Nos dois casos, somam-se as dos lotes que uma janela alta pede para se preencher (SC-006 da [005](../005-paginacao/spec.md)).
- **SC-007**: A página de contas só é baixada quando o usuário a abre.
- **SC-008**: Abrir a página de transações faz ⌈A/100⌉ consultas de contas (uma só com até 100 contas), que não se repetem ao carregar um lote, mudar um filtro ou mudar a ordenação.
- **SC-010**: Abrir a página de contas traz da API no máximo 50 contas, qualquer que seja a quantidade, mais os lotes que uma janela alta pede para se preencher.
- **SC-011**: 100% das exclusões de uma conta com transações passam pelo diálogo e por uma confirmação, e nenhuma transação é excluída ou movida sem a escolha do usuário.
- **SC-012**: Com 20.000 transações e 50 contas, o diálogo da exclusão abre em até 1 s depois do clique, no ambiente local de desenvolvimento, sem trazer da API a lista de transações.

Fora o SC-012 e o SC-008 da [005](../005-paginacao/spec.md), não há meta de tempo: o uso é pessoal, com poucas contas, e a API respondeu em 13 ms com 20 contas e 10 mil transações (medido na entrega do back).

## Fora de escopo

O back; o total somado de todas as contas; contas nos relatórios; transferência entre contas; excluir várias contas de uma vez; mover só parte das transações; e avisar que os layouts de importação que tinham a conta como padrão ficam sem ela.
