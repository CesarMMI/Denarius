# Conta

Onde o dinheiro está (conta corrente, carteira, poupança), com um nome e uma cor. Toda [transação](transacao.md) pertence a exatamente uma conta. Código: `Denarius.Domain/Entities/Account.cs`.

## Campos

| Campo | Regra |
| --- | --- |
| `Id` | `Guid`, gerado na criação |
| `Name` | Obrigatório. Sem espaços nas pontas. No máximo 100 caracteres (`NameMaxLength`). Não precisa ser único |
| `Color` | Value object `Color`, com as mesmas regras da [categoria](categoria.md#cor-color) |
| `CreatedAt`, `UpdatedAt` | UTC. `UpdatedAt` muda a cada `Update` |

## Saldo

- O saldo **não é armazenado** e não pode ser informado nem alterado diretamente: é sempre a soma dos valores das transações da conta. Uma conta nova tem saldo zero, e só criar, editar, mover ou excluir transações o muda.
- A listagem calcula três saldos para um mês (o mês atual, se nenhum for pedido):
  - **saldo ao fim do mês** (`Balance`): as transações com data até o último dia do mês, inclusive as futuras. No mês atual, é o saldo esperado; num mês passado, o saldo com que a conta fechou;
  - **movimento do mês** (`MonthBalance`): só as transações com data no mês;
  - **saldo de hoje** (`CurrentBalance`): as transações com data até hoje, sem as futuras, independente do mês pedido.
- "Hoje" e o mês atual vêm do fuso `America/Sao_Paulo`, como nos relatórios.

## Regras

- Nome vazio, só com espaços ou acima de 100 caracteres, e cor inválida: `DomainException`.
- **Exclusão:** uma conta com ao menos uma transação, de qualquer data, não pode ser excluída (`DomainException`: "Não é possível excluir uma conta que possui transações associadas."). A FK `Transactions.AccountId` é `RESTRICT`, como rede de segurança. Conta inexistente: `NotFoundException` ("Conta não encontrada."). Excluir uma conta que é a padrão de [layouts de importação](layout-de-importacao.md) não exclui os layouts: eles ficam sem conta padrão.
- `CanDelete` na listagem reflete a regra de exclusão e por isso ignora o mês pedido. Só a listagem calcula `CanDelete` e os saldos: as respostas de criação e edição os trazem com os valores padrão (saldos zero e `CanDelete` verdadeiro), como nas categorias. Depois de editar uma conta, quem precisa desses valores relê a listagem.
- **Listagem:** busca por parte do nome sem diferenciar maiúsculas nem acentos (`unaccent`); filtros por uso (com ou sem transações, de qualquer data) e pelo sinal do saldo ao fim do mês (positivo, negativo ou zero); ordem por nome (alfabética, conforme a seção [Ordenação](../api.md#ordenação) do `api.md`), saldo ao fim do mês, movimento do mês ou saldo de hoje. Empates caem no nome e depois na data de criação, ambos crescentes, e por fim no id. Somas, filtros, ordem e paginação são feitos no banco: uma consulta conta o total e outra traz a página ([Paginação](../api.md#paginação), 10 por página sem parâmetros).

## Origem

Specs [004-contas](../features/004-contas/spec.md) e [006-importacao-de-transacoes](../features/006-importacao-de-transacoes/spec.md). A migration `AddAccounts` criou a "Conta principal" (`#607D8B`) para as transações que existiam antes dela; o `Down()` mantém as transações e descarta as contas.
