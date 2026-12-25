# Categoria

Rótulo definido pelo usuário para agrupar transações, com um nome e uma cor. Código: `Denarius.Domain/Categories/Category.cs`.

## Campos

| Campo | Regra |
| --- | --- |
| `Id` | `Guid`, gerado na criação |
| `Name` | Obrigatório. Sem espaços nas pontas. No máximo 100 caracteres (`NameMaxLength`). Não precisa ser único |
| `Color` | Uma [cor](objetos-de-valor/cor.md) |
| `CreatedAt`, `UpdatedAt` | UTC. `UpdatedAt` muda a cada `Update` |

## Regras

- Nome vazio, só com espaços ou acima de 100 caracteres é recusado (`DomainException`).

## Origem

Spec [001-categorias](../features/001-categorias/spec.md).
