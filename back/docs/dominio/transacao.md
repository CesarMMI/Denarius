# Transação

Uma movimentação de dinheiro: entrada (valor positivo) ou saída (valor negativo). Código: `Denarius.Domain/Transactions/Transaction.cs`.

## Campos

| Campo | Regra |
| --- | --- |
| `Id` | `Guid`, gerado na criação |
| `Description` | Opcional. Sem espaços nas pontas; em branco vira nulo. No máximo 255 caracteres (`DescriptionMaxLength`) |
| `Date` | Obrigatória. É um dia do calendário, sem deslocamento por fuso horário: o dia e a hora ficam como recebidos e são guardados como UTC |
| `Value` | Diferente de zero, com no máximo 2 casas decimais e módulo até 9.999.999.999.999,99 (`ValueMaxAbsolute`). O sinal define o tipo |
| `CategoryId` | Obrigatório, de uma [categoria](categoria.md) existente |
| `AccountId` | Obrigatório, de uma [conta](conta.md) existente. Mudá-lo move a transação para a outra conta |
| `CreatedAt`, `UpdatedAt` | UTC. `CreatedAt` pode ser informado na criação; `UpdatedAt` muda a cada `Update` |

## Regras

- **Tipo pelo sinal:** valor positivo é entrada, negativo é saída. O tipo não é guardado, então nunca contradiz o valor.
- **Conta e categoria:** toda transação pertence a exatamente uma conta e uma categoria, e as duas existem. Nenhuma operação pode deixá-la sem uma delas; no banco, as chaves estrangeiras garantem isso (`RESTRICT`).
- **Valor sem arredondamento:** casas decimais a mais são recusadas, e não arredondadas em silêncio, porque a coluna guarda só duas.
- **Exclusão definitiva:** uma transação excluída não pode ser recuperada.
- Descrição longa demais, data ausente, valor fora das regras e categoria ou conta vazia são recusados (`DomainException`). Uma edição recusada não muda nada na transação.

## Origem

Specs [002-transacoes](../features/002-transacoes/spec.md) e [004-contas](../features/004-contas/spec.md) (a conta obrigatória).
