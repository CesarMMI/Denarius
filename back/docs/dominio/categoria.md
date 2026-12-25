# Categoria

Rótulo definido pelo usuário para agrupar transações, com um nome e uma cor. Pode existir sem nenhuma transação. Código: `Denarius.Domain/Categories/Category.cs`.

## Campos

| Campo | Regra |
| --- | --- |
| `Id` | `Guid`, gerado na criação |
| `Name` | Obrigatório. Sem espaços nas pontas. No máximo 100 caracteres (`NameMaxLength`) |
| `Color` | Value object `Color`, ver abaixo |
| `CreatedAt`, `UpdatedAt` | UTC. `UpdatedAt` muda a cada `Update` |

## Cor (`Color`)

- Aceita `#RGB` ou `#RRGGBB`, com ou sem `#`, em maiúsculas ou minúsculas.
- Normaliza para `#RRGGBB` em maiúsculas (`abc` vira `#AABBCC`). É esse o formato que a API devolve.
- Vazia ou fora do formato: `DomainException`.

## Regras

- Nome vazio, só com espaços ou acima de 100 caracteres é recusado (`DomainException`).
- **Exclusão:** uma categoria com ao menos uma transação, em qualquer mês, não pode ser excluída (`DomainException`: "Não é possível excluir uma categoria que possui transações associadas."). Categoria inexistente: `NotFoundException`. Excluir uma categoria que é a padrão de [layouts de importação](layout-de-importacao.md) não exclui os layouts: eles ficam sem categoria padrão.
- **Derivados na listagem:** `TransactionCount` e `Balance` (soma dos valores) saem das transações da categoria no mês pedido, ou em todo o histórico sem mês, calculados no banco (`CategoryRepository.ListWithUsageAsync`). `CanDelete` reflete a regra de exclusão e por isso ignora o mês pedido.
- **Listagem:** busca por parte do nome sem diferenciar maiúsculas nem acentos (`unaccent`); filtro por uso no recorte pedido; ordem por nome (alfabética, conforme a seção [Ordenação](../api.md#ordenação) do `api.md`), quantidade de transações ou saldo. Empates caem no nome e depois na data de criação, ambos crescentes, e por fim no id. Contagem, soma, filtros, ordem e paginação são feitos no banco ([Paginação](../api.md#paginação), 10 por página sem parâmetros).

## Relações

Uma categoria tem muitas [transações](transacao.md); cada transação tem exatamente uma categoria.

## Origem

Specs [001-categorias](../features/001-categorias/spec.md), [003-relatorios](../features/003-relatorios/spec.md) e [006-importacao-de-transacoes](../features/006-importacao-de-transacoes/spec.md).
