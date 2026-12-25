# Conta

Onde o dinheiro está (conta corrente, carteira, poupança), com um nome e uma cor. Código: `Denarius.Domain/Accounts/Account.cs`.

## Campos

| Campo | Regra |
| --- | --- |
| `Id` | `Guid`, gerado na criação |
| `Name` | Obrigatório. Sem espaços nas pontas. No máximo 100 caracteres (`NameMaxLength`). Não precisa ser único |
| `Color` | Uma [cor](objetos-de-valor/cor.md) |
| `CreatedAt`, `UpdatedAt` | UTC. `UpdatedAt` muda a cada `Update` |

## Regras

- **Saldo:** é sempre a soma dos valores das [transações](transacao.md) da conta. Não é armazenado e não pode ser informado nem alterado diretamente: uma conta nova tem saldo zero, e só criar, editar, mover ou excluir transações o muda.
- Nome vazio, só com espaços ou acima de 100 caracteres é recusado (`DomainException`).

## Origem

Spec [004-contas](../features/004-contas/spec.md).
