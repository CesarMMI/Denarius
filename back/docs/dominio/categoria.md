# Categoria

Rótulo definido pelo usuário para agrupar transações, com um nome e uma cor. Código: `Denarius.Domain/Categories/Category.cs`.

## Campos

| Campo | Regra |
| --- | --- |
| `Id` | `Guid`, gerado na criação |
| `Name` | Obrigatório: um [nome](objetos-de-valor/nome.md). Não precisa ser único |
| `Color` | Uma [cor](objetos-de-valor/cor.md) |
| `CreatedAt`, `UpdatedAt` | UTC, até o microssegundo. `UpdatedAt` muda a cada `Update` |

## Regras

- Um nome ou uma cor fora das regras de [nome](objetos-de-valor/nome.md) e de [cor](objetos-de-valor/cor.md) é recusado (`DomainException`).

## Origem

Spec [001-categorias](../features/001-categorias/spec.md).
