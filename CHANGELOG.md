# Changelog

As mudanças entregues no Denarius a partir de 2026-12-25; as anteriores estão no histórico do git. O que falta fazer está no [ROADMAP.md](ROADMAP.md).

Cada entrada diz o que mudou para quem usa ou mantém o sistema, com o projeto (`back` ou `front`), o item do roadmap e o hash do commit. As seções possíveis são **Adicionado**, **Alterado**, **Corrigido** e **Removido**; uma mudança incompatível da API leva a marca **Incompatível**.

## Não lançado

### Alterado

- **Pastas por contexto no `Domain` e no `Application`** (`back`, R21, `bb74065`): o que é de um assunto fica junto (`Accounts`, `Categories`, `Transactions`, `Imports` e `Reports`), e o que vários usam fica em `Shared`. No `Application`, cada operação tem a sua pasta, com o caso de uso e os tipos de entrada e saída dela. Só mudam as pastas e os namespaces: a API, o banco e as regras são os mesmos.
- **Documentos de domínio só com a entidade** (`back`, R01, `e54c728`): `transacao.md`, `conta.md` e `categoria.md` descrevem o que cada entidade é. Listagem, lote, relatórios e leitura de arquivos ficam nas specs, que já os cobriam. A regra da cor ganhou um documento próprio, `objetos-de-valor/cor.md`, e o critério do que vai em cada lugar está no `back/AGENTS.md`.
- **Value object `Money` para o valor da transação** (`back`, R04, `81c8e18`): as regras do valor ficam num lugar só, e a importação deixa de depender de exceções e de valores fictícios para obter o motivo do erro. A API, o banco e as mensagens são os mesmos. Muda só a ordem da validação ao criar, editar ou registrar em lote: se o valor e outro campo estiverem errados, o motivo do valor vem primeiro.
- **Value object `Name` para o nome de contas, categorias e layouts de importação** (`back`, R11, `a11b968`): a regra, que estava repetida nas três entidades, fica num lugar só. As mensagens de erro passam a ser as mesmas para as três: "O nome não pode ser vazio." e "O nome não pode ter mais que 100 caracteres.". O resto da API e o banco são os mesmos. Se o nome e a cor estiverem errados, o motivo do nome agora vem primeiro.
- **Checagem de existência sem carregar o registro** (`back`, R17, `da017b7`): criar ou editar uma transação ou um layout de importação só pergunta ao banco se a categoria e a conta existem, em vez de lê-las inteiras. A checagem, que estava copiada em três lugares, fica num só.
- **Cada caso de uso com o seu `Input` e o seu `Output`** (`back`, R15, primeira parte, `8068ea9`): todo endpoint recebe o `Input` do caso de uso inteiro e devolve o `Output` dele, em vez de montar a entrada a partir de parâmetros soltos e dividir a mesma saída entre criar, editar e listar. As rotas, os status e o JSON são os mesmos. No OpenAPI, mudam os nomes dos schemas, e a página ganha os valores padrão. Um parâmetro de consulta inválido agora é citado no texto do erro 400 ("… is not valid for asc.").
- **Criar e editar conta e categoria devolvem só o que é delas** (`back`, R15, segunda parte, `60ec3ae`) — **Incompatível**: a resposta traz id, datas, nome e cor. Os saldos, a contagem e o `canDelete` vinham sempre zerados e verdadeiro, mesmo quando havia transações, e agora estão só na listagem. Contratos de contas e de categorias 3.0.0.
- **Nomes `page` e `pageSize` nos erros e no OpenAPI** (`back`, R15, segunda parte, `60ec3ae`) — **Incompatível** para quem lê as chaves `Page` e `PageSize` dos erros das listas: elas seguem o contrato, como os outros parâmetros. Na consulta, os nomes continuam aceitos com qualquer combinação de maiúsculas. Contrato comum da paginação 2.0.0.
- **Limites nas mensagens de erro vêm das constantes** (`back`, R20): o 2.000 dos lotes e das linhas de um arquivo, os 5 MB do arquivo e o valor máximo de uma transação estavam escritos à mão nas mensagens. Agora mudar o limite muda também o texto. As mensagens são as mesmas.

### Corrigido

- **Editar grava só o que mudou** (`back`, R19, `037740c`): mudar só o valor de uma transação regravava todas as colunas dela, inclusive a data de criação. Agora o `UPDATE` leva só as colunas alteradas e o `UpdatedAt`, e o mesmo vale para contas, categorias e layouts de importação. O repositório não tem mais `UpdateAsync`: a entidade lida por `GetByIdAsync` é acompanhada, e o `SaveChangesAsync` grava as mudanças dela. A API é a mesma.
- **OpenAPI com os status e os erros de cada endpoint** (`back`, R16, `9f79f99`): o documento declarava só o 200 em todos os endpoints, inclusive nos que respondem 201 e 204. Agora declara o status de sucesso e os erros que cada um devolve, com o formato deles. O `orderBy` de contas e de categorias e o `balanceSign`, que apareciam como número, mostram os nomes que a consulta aceita. As respostas da API são as mesmas, mas um cliente gerado a partir do documento muda ao ser gerado de novo.
- **Transação sem categoria responde 400** (`back`, R09, `da017b7`) — **Incompatível**: criar ou editar uma transação com a categoria vazia ou ausente respondia 404 "Categoria não encontrada.". Agora responde 400 "A categoria da transação é obrigatória.", como já era com a conta e no lote. Uma categoria que não existe continua 404.
- **Cores iguais também são iguais com `==`** (`back`, R05, `b90919d`): antes, só o `Equals` comparava pelo valor, e o `==` dava falso para duas cores iguais. O `Color` agora é um `sealed record`, o formato dos próximos value objects, e a classe base `ValueObject` foi removida.
- **Leitura do banco sem validar de novo** (`back`, R02, `0cf4116`): transações, contas e categorias eram lidas pelo construtor público, que aplica as regras de criação. Um registro antigo que quebrasse uma regra nova daria erro ao ser lido. Agora o EF Core usa um construtor próprio, sem regras, e cada entidade tem um só construtor público.
- **Edição de transação recusada não muda mais nada** (`back`, R03, `0cf4116`): com um valor inválido, a descrição e a data já tinham mudado em memória quando a edição era recusada. Agora tudo é validado antes de qualquer campo mudar.

### Removido

- **Métodos de repositório sem uso** (`back`, R10, `037740c`): as versões síncronas de `IRepository` (`GetById`, `Add`, `Update` e `Delete`), o `SaveChanges` de `IUnitOfWork` e o `GetAllAsync` das transações, que lia a tabela inteira. Nenhum código da aplicação os chamava.
