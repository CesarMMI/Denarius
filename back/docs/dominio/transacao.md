# Transação

Uma movimentação de dinheiro: entrada (valor positivo) ou saída (valor negativo). Código: `Denarius.Domain/Transactions/Transaction.cs`.

## Campos

| Campo | Regra |
| --- | --- |
| `Id` | `Guid`, gerado na criação |
| `Description` | Obrigatória: uma [descrição](objetos-de-valor/descricao.md) |
| `Date` | Obrigatória. Um dia do calendário (`DateOnly`), sem hora nem fuso. Vai até 31/12/9999; 01/01/0001 é o valor vazio do tipo e conta como data ausente |
| `Value` | Obrigatório: um valor em [dinheiro](objetos-de-valor/dinheiro.md). O sinal define o tipo |
| `CategoryId` | Obrigatório, de uma [categoria](categoria.md) existente |
| `AccountId` | Obrigatório, de uma [conta](conta.md) existente. Mudá-lo move a transação para a outra conta |
| `CreatedAt`, `UpdatedAt` | UTC, até o microssegundo. `CreatedAt` pode ser informado na criação; `UpdatedAt` muda a cada `Update` |

## Regras

- **Tipo pelo sinal:** valor positivo é entrada, negativo é saída. O tipo não é guardado, então nunca contradiz o valor.
- **Conta e categoria:** toda transação pertence a exatamente uma conta e uma categoria, e as duas existem. Nenhuma operação pode deixá-la sem uma delas; no banco, as chaves estrangeiras garantem isso (`RESTRICT`).
- **Exclusão definitiva:** uma transação excluída não pode ser recuperada.
- Data ausente e categoria ou conta vazia são recusadas (`DomainException`). Uma edição recusada não muda nada na transação.

## Origem

Specs [002-transacoes](../features/002-transacoes/spec.md) e [004-contas](../features/004-contas/spec.md) (a conta obrigatória). A migration `RequireTransactionDescriptionAndStoreDateAsDay` deu às transações antigas sem descrição o nome da categoria delas e tirou a hora das datas.
