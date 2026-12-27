# Conta

Onde o dinheiro está (conta corrente, carteira, poupança), com um nome e uma cor. Código: `Denarius.Domain/Accounts/Account.cs`.

## Campos

| Campo | Regra |
| --- | --- |
| `Id` | `Guid`, gerado na criação |
| `Name` | Obrigatório: um [nome](objetos-de-valor/nome.md). Não precisa ser único |
| `Color` | Uma [cor](objetos-de-valor/cor.md) |
| `CreatedAt`, `UpdatedAt` | UTC, até o microssegundo. `UpdatedAt` muda a cada `Update` |

## Regras

- **Saldo:** é sempre a soma dos valores das [transações](transacao.md) da conta. Não é armazenado e não pode ser informado nem alterado diretamente: uma conta nova tem saldo zero, e só criar, editar, mover ou excluir transações o muda.
- Um nome ou uma cor fora das regras de [nome](objetos-de-valor/nome.md) e de [cor](objetos-de-valor/cor.md) é recusado (`DomainException`).

## Origem

Spec [004-contas](../features/004-contas/spec.md).
