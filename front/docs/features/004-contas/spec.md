# Contas

## Objetivo

O back passou a ter contas (onde o dinheiro está: conta corrente, carteira, poupança), e toda transação pertence a uma ([back 004-contas](../../../../back/docs/features/004-contas/spec.md)). O front precisa acompanhar isso. O usuário abre `/accounts` pelo menu e vê cada conta na sua cor, com o saldo de hoje, o saldo ao fim do mês e o movimento do mês. Na mesma página, ele busca, filtra e ordena a lista e cria, edita e exclui contas. Na página de transações, ele escolhe a conta de cada transação, vê a conta em cada linha e filtra a lista por conta. A página consome só o que o back já oferece ([contrato de contas 1.0.0](../../../../back/docs/features/004-contas/contracts/accounts-api.yaml), [contrato de transações 2.0.0](../../../../back/docs/features/002-transacoes/contracts/transactions-api.yaml), [`back/docs/api.md`](../../../../back/docs/api.md)) e não muda o back.

Hoje a API exige `accountId` no `POST` e no `PUT` de transações, e o front não o envia. Por isso, até esta feature sair, criar, editar e "Desfazer" uma exclusão de transação são recusados.

## Cenários

**Página de contas**
1. **Abrir**: ao escolher "Contas" no menu, a página abre em `/accounts`, com o item marcado e o mês atual no campo "Mês". Cada linha mostra o nome num rótulo na cor da conta, o "Saldo atual", o "Saldo no fim do mês" e o "Movimento do mês", em BRL. Os valores negativos aparecem em vermelho, e a lista vem em ordem de nome A–Z.
2. **Mês**: escolher outro mês recarrega a lista com o saldo no fim daquele mês e o movimento dele. O "Saldo atual" não muda, porque é sempre o de hoje. Num mês passado, o saldo no fim do mês é o saldo com que a conta fechou. No mês atual, ele inclui as transações futuras do mês.
3. **Estados da lista**: enquanto carrega sem linhas, aparece um indicador. Sem contas, "Nenhuma conta encontrada.". Com falha, "Não foi possível carregar as contas.", e "Recarregar" busca a lista de novo.
4. **Criar e editar**: "Nova conta" abre o diálogo com "Nome" vazio, o contador "0/100" e a primeira cor da paleta. "Salvar" mostra "Conta criada." e atualiza a lista, e a conta nova aparece com os saldos zerados. "Editar" abre "Editar conta" com o nome e a cor, e "Salvar" mostra "Conta salva.". Não há campo de saldo. Sem nome, ou com um nome só de espaços, o diálogo continua aberto e mostra "Informe um nome".
5. **Recusa ao salvar**: a página mostra a mensagem da API, ou "Não foi possível salvar a conta.", com "Fechar".
6. **Excluir**: "Excluir" numa conta sem transações a exclui na hora, sem confirmação, e mostra `Conta "Carteira" excluída.` por 5 s com "Desfazer". "Desfazer" cria de novo a conta com o mesmo nome e a mesma cor e mostra `Conta "Carteira" restaurada.`.
7. **Exclusão bloqueada**: numa conta com transações, de qualquer mês, "Excluir" fica desabilitado, com a dica "Não é possível excluir uma conta com transações, mesmo que em outros meses.". Se a API recusar mesmo assim, porque a lista estava desatualizada, a página mostra a mensagem dela, ou "Não foi possível excluir a conta.".
8. **Buscar, filtrar, ordenar**: os filtros começam ocultos. "Nome" busca por parte do nome. "Transações" filtra por "Todas", "Com transações" ou "Sem transações". "Saldo no fim do mês" filtra por "Todos", "Positivo", "Negativo" ou "Zero". O menu "Ordenar: …" tem nome A–Z e Z–A, e maior ou menor primeiro para cada um dos três saldos.
9. **Ir às transações**: o "Movimento do mês" de cada conta é um link para `/transactions?accountId=<id>&month=YYYY-MM`, com o mês escolhido.

**Página de transações**
10. **Coluna "Conta"**: cada linha mostra a conta num rótulo na cor dela, entre "Categoria" e "Valor".
11. **Formulário**: o diálogo ganha o campo obrigatório "Conta", depois de "Categoria", com as contas em ordem de nome. Numa transação nova, o campo começa com a conta do filtro em uso ou, sem filtro, com a primeira conta. Na edição, ele começa com a conta da transação, e trocar a conta move a transação. Sem conta escolhida, o campo mostra "Escolha uma conta".
12. **Sem contas**: com as contas em falha, "Nova transação" mostra "Não foi possível carregar as contas. Tente novamente.". Sem nenhuma conta cadastrada, mostra "Cadastre uma conta antes de registrar uma transação." com a ação "Ver contas". Nos dois casos, o diálogo não abre.
13. **Filtro "Conta"**: um filtro com "Todas" ou uma das contas, que se combina com os outros e tem o seu "Limpar conta". O endereço aceita `?accountId=<id>`, junto com os outros filtros, e então a página abre com os filtros à vista.
14. **Desfazer**: restaurar uma transação excluída a recria na mesma conta.

**Casos-limite**
- O nome da conta segue as regras do nome da categoria: até 100 caracteres, espaços das pontas removidos pela API, e nome só com espaços recusado no próprio campo. A cor também segue as da categoria. Nomes e mensagens da API aparecem como texto, nunca como marcação.
- Uma transação cuja conta não está entre as carregadas, por ter sido criada em outra janela, aparece sem rótulo na coluna "Conta" até "Recarregar", como a categoria hoje.
- Um `accountId` malformado no endereço mostra "Não foi possível carregar as transações.". Um id bem formado de uma conta que não existe traz a lista vazia.
- Duas contas podem ter o mesmo nome e a mesma cor. Nesse caso, elas só se distinguem pelos saldos.
- A "Conta principal", criada pela migration do back para as transações que já existiam, é uma conta comum: pode ser renomeada e só pode ser excluída depois de ficar sem transações.

## Requisitos

- **FR-001**: A aplicação DEVE oferecer a página de contas em `/accounts`, com o título "Contas" e o item "Contas" no menu, depois de "Categorias", marcado enquanto a página está aberta. A página DEVE ser carregada só quando aberta.
- **FR-002**: A página DEVE listar as contas na ordem da API, numa tabela com as colunas "Nome" (rótulo na cor da conta, com as mesmas regras de contraste das categorias), "Saldo atual", "Saldo no fim do mês" e "Movimento do mês", em BRL com formatação pt-BR e em vermelho quando negativos, e com as ações "Editar" e "Excluir".
- **FR-003**: O campo "Mês" DEVE começar no mês atual, estar sempre preenchido e não oferecer "Limpar". Mudar o mês DEVE recarregar a lista com os saldos daquele mês. O "Saldo atual" é sempre o de hoje.
- **FR-004**: A página DEVE ter os estados da lista, o "Recarregar", o diálogo de criar e editar (nome obrigatório com contador "N/100", paleta e "Cor personalizada"), as mensagens, a exclusão com "Desfazer", o bloqueio da exclusão e o tratamento das recusas da API iguais aos da página de categorias ([001](../001-categorias/spec.md), FR-006 a FR-014, FR-040, FR-042 e FR-043), com os textos trocados para conta ("Nova conta", "Editar conta", "Conta criada.", "Conta salva.", `Conta "<nome>" excluída.`, `Conta "<nome>" restaurada.`, `Não foi possível restaurar a conta "<nome>".`, "Não foi possível salvar a conta.", "Não foi possível excluir a conta.", e a dica do Cenário 7). O diálogo NÃO DEVE ter campo de saldo.
- **FR-005**: Os filtros DEVEM começar ocultos e ser "Nome" (parte do nome, sem diferenciar maiúsculas nem acentos, aplicado depois de uma pausa de 300 ms ou ao sair do campo), "Transações" ("Todas", "Com transações", "Sem transações": transações de qualquer data) e "Saldo no fim do mês" ("Todos", "Positivo", "Negativo", "Zero"). Cada filtro preenchido DEVE ter o seu botão "Limpar …". A filtragem DEVE ser feita pela API.
- **FR-006**: O menu de ordenação DEVE oferecer "Nome (A–Z)" (o padrão), "Nome (Z–A)", "Maior saldo atual primeiro", "Menor saldo atual primeiro", "Maior saldo no fim do mês primeiro", "Menor saldo no fim do mês primeiro", "Maior movimento do mês primeiro" e "Menor movimento do mês primeiro". A ordenação DEVE ser feita pela API.
- **FR-007**: O "Movimento do mês" de cada conta DEVE ser um link para `/transactions?accountId=<id>&month=YYYY-MM`, com o mês em uso.
- **FR-008**: Escolher de novo a ordenação em uso ou o mesmo mês, ou terminar de digitar com o nome já aplicado, NÃO DEVE refazer a consulta, como nas outras páginas.
- **FR-009**: A lista de transações DEVE ter a coluna "Conta", entre "Categoria" e "Valor", com o nome da conta num rótulo na cor dela.
- **FR-010**: O diálogo de transação DEVE ter o campo obrigatório "Conta", depois de "Categoria", com as contas em ordem de nome ("Escolha uma conta" quando vazio). Numa transação nova, o campo DEVE começar com a conta do filtro em uso ou, sem ele, com a primeira conta. Na edição, DEVE começar com a conta da transação. Salvar DEVE enviar o `accountId`.
- **FR-011**: "Nova transação" NÃO DEVE abrir o diálogo enquanto as contas estiverem em falha ("Não foi possível carregar as contas. Tente novamente.", 5 s, "Fechar") ou quando não houver nenhuma conta ("Cadastre uma conta antes de registrar uma transação.", com a ação "Ver contas", que abre `/accounts`). Até a primeira carga das contas terminar, "Nova transação" DEVE ficar desabilitado, para não confundir uma lista ainda vazia com "nenhuma conta".
- **FR-012**: A página de transações DEVE ter o filtro "Conta" ("Todas" ou uma das contas, em ordem de nome), com "Limpar conta", e DEVE aceitar `?accountId=<id>` no endereço, junto com `categoryId` e `month`, abrindo com os filtros à vista.
- **FR-013**: "Desfazer" uma exclusão de transação DEVE recriá-la com a mesma conta, além da mesma data, valor, categoria e descrição.
- **FR-014**: A página de transações DEVE buscar as contas só ao abrir, em "Recarregar", na atualização do FR-048 e na recusa do FR-053 da [002](../002-transacoes/spec.md). Uma falha das contas DEVE ser tratada como a das categorias: "Não foi possível carregar as transações.".
- **FR-015**: Os botões só com ícone DEVEM ter nome acessível, como nas outras páginas ("Recarregar", "Exibir filtros"/"Ocultar filtros", "Ordenar: …", "Editar", "Excluir", "Limpar nome", "Limpar transações", "Limpar saldo no fim do mês" e "Limpar conta").

## Critérios de sucesso

- **SC-001**: Com a feature entregue, 100% das tentativas válidas de criar, editar e restaurar uma transação são aceitas pela API, porque o front envia a conta.
- **SC-002**: A partir de qualquer página, o usuário vê os saldos de todas as contas com um clique no menu, e 100% das contas que a API devolve aparecem com os três saldos.
- **SC-003**: Da lista de contas, o usuário chega às transações de uma conta naquele mês com um clique.
- **SC-004**: Criar uma conta leva três ações a partir da lista ("Nova conta", digitar o nome e "Salvar"), porque a cor já vem escolhida.
- **SC-005**: 100% das tentativas de excluir uma conta com transações são impedidas, pelo botão desabilitado ou pela recusa da API explicada ao usuário.
- **SC-006**: Abrir a página de contas faz uma única consulta. Cada mudança de filtro, de ordenação ou de mês faz uma única nova consulta. Abrir a página de transações faz uma consulta de contas a mais, que não se repete a cada mudança de filtro.
- **SC-007**: A página de contas só é baixada quando o usuário a abre.

Não há meta de tempo: o uso é pessoal, com poucas contas, e a API respondeu em 13 ms com 20 contas e 10 mil transações (T018 do back).

## Fora de escopo

O back. Total somado de todas as contas. Ordenar transações por conta, que a API não oferece. Contas nos relatórios. Transferência entre contas.

## Alteração de 2026-11-16: paginação

A API passou a devolver a lista de contas em páginas ([back 004](../../../../back/docs/features/004-contas/spec.md), contrato 2.0.0). As páginas de contas e de transações adotam a paginação do front ([005](../005-paginacao/spec.md)). Esta alteração substitui a última frase do SC-006.

- **FR-016**: A lista da página de contas DEVE ser paginada conforme a [005](../005-paginacao/spec.md). O mês, os filtros e a ordenação continuam como estão, e mudá-los volta à página 1.
- **FR-017**: As contas da página de transações (o filtro "Conta", o campo "Conta" do formulário e a etiqueta de cada linha) DEVEM ser a lista completa da [005](../005-paginacao/spec.md) (FR-011), em ordem de nome. Uma falha dela DEVE ser tratada como hoje (FR-011 e FR-014), e "Nova transação" continua desabilitado até ela chegar.
- **SC-008**: Abrir a página de transações faz ⌈A/100⌉ consultas de contas (uma só com até 100 contas), que não se repetem ao mudar de página, de tamanho, de filtro ou de ordenação.

## Alteração de 2026-11-29: peças compartilhadas

A página de transações usa a lista de contas e, até aqui, tirava essas peças de dentro desta feature, por uma exceção à F1 aprovada em 2026-11-11. Elas passam a ser compartilhadas e a exceção se encerra. É só organização: nada muda para o usuário.

- **FR-018**: As páginas de contas e de transações DEVEM manter o comportamento, os textos e as consultas à API que têm hoje.
- **SC-009**: A suíte que já existe passa sem nenhum teste removido ou enfraquecido, e nenhum arquivo de `transactions/` importa de `accounts/`.

## Alteração de 2026-12-18: rolagem infinita, seleção e ordenação por coluna

A lista de contas adota o padrão de listas da [005](../005-paginacao/spec.md) (alteração de 2026-12-18). Esta alteração substitui a paginação (FR-016), o "começar ocultos" do FR-005, o menu de ordenação (FR-006 e "Escolher de novo a ordenação em uso" do FR-008), os nomes "Exibir filtros"/"Ocultar filtros" e "Ordenar: …" do FR-015 e o "mudar de página, de tamanho" do SC-008, que passa a valer para carregar um lote. A ordenação das transações por conta, que estava em "Fora de escopo", passa a existir na lista de transações ([002](../002-transacoes/spec.md), FR-035). O mês e os filtros continuam os mesmos.

- **FR-019**: A lista de contas DEVE seguir a rolagem infinita, a seleção, a ordenação por coluna, os filtros à vista, o cabeçalho fixo e o contador da [005](../005-paginacao/spec.md) (FR-014 a FR-030). As colunas ordenáveis são "Nome" (o padrão, de A a Z), "Saldo atual", "Saldo no fim do mês" e "Movimento do mês"; o contador conta "contas" ("1 conta"); e o checkbox de cada linha se chama "Selecionar <nome>". O "Mês" conta como filtro: mudá-lo volta ao topo e limpa a seleção.
- **SC-010**: Abrir a página de contas traz da API no máximo 50 contas, qualquer que seja a quantidade.

## Alteração de 2026-12-25: excluir com transações

A API passou a aceitar a exclusão de uma conta com transações, desde que o pedido diga o que fazer com elas: excluí-las junto ou movê-las para outra conta ([contrato 3.1.0](../../../../back/docs/features/004-contas/contracts/accounts-api.yaml)). A página deixa de bloquear o "Excluir" e pede essa escolha num diálogo, igual ao da página de categorias ([001](../001-categorias/spec.md), cenários 11 a 19).

Esta alteração substitui a exclusão bloqueada: o cenário 7, "o bloqueio da exclusão" e a dica do FR-004, o "só pode ser excluída depois de ficar sem transações" dos Casos-limite e o SC-005. Excluir uma conta sem transações continua igual, com "Desfazer" (cenário 6).

### Cenários

15. **Mover**: "Excluir" na conta "Carteira", com 1.234 transações, abre "Excluir a conta Carteira?", com "Mover para outra conta" já marcada. Com "Banco" no campo "Conta de destino", "Mover e excluir" passa as transações para "Banco", e a página mostra "Conta excluída. Transações movidas para Banco.". Os três saldos de "Banco" passam a incluir as transações movidas. Os relatórios não mudam, porque não separam as contas, e por isso não há aviso nesta opção.
16. **Excluir junto**: com "Excluir as transações também", o diálogo avisa "O saldo desta conta deixa de existir, e os relatórios mudam, também os de meses passados.". "Excluir tudo" exclui a conta e as transações, e a página mostra "Conta e transações excluídas.".

### Requisitos

- **FR-020**: A exclusão de uma conta DEVE seguir as regras da exclusão de uma categoria com transações ([001](../001-categorias/spec.md), FR-027 a FR-034, com os cenários 11 a 19 e os casos-limite deles), com os textos trocados para conta: "Excluir a conta <nome>?", "Esta conta tem N transações, somando todos os meses.", "Mover para outra conta", "Conta de destino", "Escolha uma conta de destino", "Não há outra conta para onde mover as transações.", "Conta excluída. Transações movidas para <destino>.", "Conta e transações excluídas.", "Não foi possível buscar as transações da conta. Tente novamente.", "A conta já tinha sido excluída. Confira as transações.", o endereço `/transactions?accountId=<id>` e o aviso do cenário 16. "Mover para outra conta" não tem aviso.

### Critérios de sucesso

- **SC-011**: 100% das exclusões de uma conta com transações passam pelo diálogo e por uma confirmação, e nenhuma transação é excluída ou movida sem a escolha do usuário.
- **SC-012**: Com 20.000 transações e 50 contas, o diálogo abre em até 1 s depois do clique, no ambiente local de desenvolvimento, sem trazer da API a lista de transações.

### Fora de escopo

O mesmo da alteração das categorias: mudar o back, excluir várias contas de uma vez, mover só parte das transações e avisar dos layouts de importação que ficam sem a conta padrão.
