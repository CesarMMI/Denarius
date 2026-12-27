# Plano: Gestão de categorias

**Spec**: [spec.md](./spec.md) · **Pesquisa**: [research.md](./research.md) · **Contrato**: [contracts/categories-api.yaml](./contracts/categories-api.yaml)

Plano retroativo: documenta o design já entregue, sem trabalho novo.

## Conferência com as regras

- Camadas (B1): a validação fica em `Category` e `Color` (Domain), a orquestração nos casos de uso (Application), o EF Core em Infrastructure e o `CategoriesController` só chama casos de uso.
- Compatibilidade da API (B2): documenta `api/categories` como está, sem mudança.
- Migrations (B3): a tabela `Categories` nasce em `20260813225006_InitialCreate`, com `Down()` não destrutivo.
- Segurança (II): validação no Domain, consultas por LINQ, erros como `ProblemDetails` pelo `GlobalExceptionHandler` sem detalhe interno.
- Performance (III): a busca por nome roda no banco; a agregação de uso ainda carrega todas as transações em memória (ver Decisões).

## Mudanças

- **Domínio**: `Category`, `Color`, `ICategoryRepository`. Campos e regras em [categoria](../../dominio/categoria.md).
- **Aplicação**: casos de uso Create, Update, Delete e List, com `IO/Categories/`.
- **Infraestrutura**: `CategoryConfiguration`, `CategoryRepository`, FK `Transactions.CategoryId` com `ON DELETE RESTRICT`.
- **API**: `GET`, `POST`, `PUT` e `DELETE` em `api/categories`. Convenções e erros em [api.md](../../api.md).

## Decisões

Detalhes e alternativas em [research.md](./research.md).

- Validação só no Domain, sem biblioteca externa nem data annotations.
- Exclusão protegida duas vezes: `ExistsByCategoryIdAsync` no caso de uso (400 com explicação) e FK `RESTRICT` como rede de segurança.
- Uso por categoria agregado em memória na camada Application (`GroupBy`), por simplicidade na escala single-tenant; o próprio research aponta revisitar se o volume crescer. Substituído na alteração de 2026-11-16 (abaixo): o uso passou a ser calculado no banco.
- Erros mapeados por um `GlobalExceptionHandler` compartilhado (404, 400, 500).

## Testes previstos

- Domain: `CategoryTests`.
- Application: um conjunto por caso de uso em `UseCases/Categories/`.
- WebAPI.Tests: `CategoriesControllerTests` cobre roteamento, binding da query do `List` e o `Location` do `201`.

## Verificação

1. `dotnet test` com as suítes verdes.
2. Com a API no ar: `POST /api/categories` devolve `201` e `Location`, só com o que é da categoria (3.0.0); `GET` lista ordenado por nome; `PUT` com cor `#0F0` devolve `#00FF00`; `DELETE` devolve `204`.
3. Nome vazio ou cor inválida devolve `400` com `ProblemDetails`; excluir categoria com transação devolve `400`.
4. `GET /api/categories?dateRef=<mês>` conta só as transações do mês.

## Alteração de 2026-11-16: paginação, ordenação e cálculo no banco

**Spec**: FR-015 a FR-018, cenários 9 e 10, SC-006, SC-007 · **Contrato**: [contracts/categories-api.yaml](./contracts/categories-api.yaml) (2.0.0) · **Peças comuns**: [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/plan.md)

### Conferência com as regras

- Camadas (B1): a quantidade, o saldo, os filtros e a ordem saem do `ListCategoriesUseCase`, onde hoje são calculados em memória (`ListCategoriesUseCase.cs:11`), e vão para uma consulta do `CategoryRepository`, atrás de `ICategoryRepository.ListWithUsageAsync(CategoryListQuery, Page)`, com os tipos da consulta no `Domain`, como em contas. O caso de uso só traduz o input e converte a saída, e deixa de depender do `ITransactionRepository`.
- Compatibilidade da API (B2): **incompatível**. O corpo do `GET api/categories` passa de array a `{ items, total }`. Exceção à B2 aprovada pelo usuário em 2026-11-13 e confirmada em 2026-11-16: sai sem versionar a rota. O contrato vai para 2.0.0, e o caminho de migração é o consumidor ler `items` e, se precisar da lista completa, percorrer as páginas. A ordem por nome passa a ser a pt-BR, com desempates (FR-015). Os demais parâmetros não mudam.
- Migrations (B3): nenhuma. A collation `pt_br_icu` já existe, e o índice de `Transactions.CategoryId` atende às subconsultas.
- Segurança (II): `page`/`pageSize` validados pelo `PageQuery`; a busca continua parametrizada (`unaccent`); nenhum valor em log.
- Performance (III): SC-006. Hoje a listagem carrega todas as transações (`transactionRepository.GetAllAsync()`). Passa a uma consulta com subconsultas correlacionadas de contagem e soma por categoria, como os saldos de contas, mais a contagem do total e a página. Medição em T011.

### Mudanças

- **Domínio** (`Domain/Repositories/`):
  - `CategoryListQuery`: `Name` (aparado), `From`/`To` (mês em UTC, meio-aberto, como em transações), `WithTransaction?`, `SortBy` (`CategorySortField`: `Name`, `TransactionCount`, `Balance`) e `Ascending`.
  - `CategoryUsage`: `Category`, `TransactionCount`, `Balance` e `HasTransactions`.
  - `ICategoryRepository.ListWithUsageAsync(CategoryListQuery, Page)` → `Task<PagedResult<CategoryUsage>>`, no lugar de `GetAllAsync(string?)`, que só a listagem usa.
- **Infraestrutura**: `CategoryRepository.ListWithUsageAsync`:
  - consulta com `AsNoTracking()` (o `GetAllAsync` de hoje não o usa);
  - filtro por nome (`unaccent`, como hoje);
  - projeção com a contagem e a soma das transações do mês (ou de todas, sem mês) e `HasTransactions` sem o recorte do mês;
  - `WithTransaction` sobre a contagem do mês, como hoje (`ListCategoriesUseCase.cs:31`);
  - ordem pelo campo pedido, depois nome em `pt_br_icu`, depois `CreatedAt`, ambos crescentes, e `ThenById`;
  - `ToPagedResultAsync`.
- **Aplicação**: `ListCategoriesInput` ganha `Page`; `ListCategoriesUseCase` monta a `CategoryListQuery` (trim, branco vira nulo, mês) e converte com `CanDelete = !HasTransactions`; `IListCategoriesUseCase` devolve `PagedOutput<CategoryOutput>`.
- **API**: `CategoriesController.List` ganha `[FromQuery] PageQuery` e devolve `PagedOutput<CategoryOutput>`.

### Decisões

- **Consulta única no banco, no padrão de contas** (`AccountRepository.cs:24`), e não um `GROUP BY` com junção: o padrão já foi medido em contas e mantém as categorias sem transação com zeros.
- **Mês em UTC meio-aberto**, como em transações e contas. Hoje o fim é `AddTicks(-1)` com `DateTimeKind.Unspecified` (`ListCategoriesUseCase.cs:19`); a diferença só aparece com fração de segundo além de 23:59:59,9999999, a mesma diferença aceita em transações.
- **Testes migrados de camada:** os testes de `ListCategoriesUseCaseTests` que verificam quantidade, saldo, mês, filtro de uso, `CanDelete` e ordenação (`:62` a `:205`) testam um comportamento que sai do caso de uso e vai para o repositório. Eles são reescritos em `CategoryRepositoryTests`, contra o banco, com as mesmas asserções (SC-007). No caso de uso ficam os testes da tradução do input e da conversão da saída. Os três testes de busca de `CategoryRepositoryTests` (`GetAllAsync_*`) passam para `ListWithUsageAsync`, com as mesmas asserções. Nenhuma verificação se perde.
- **`ITransactionRepository.GetAllAsync`** fica sem uso em produção, mas continua no repositório com o seu teste: removê-lo não faz parte desta alteração.

### Testes previstos

| Camada | Testes |
| --- | --- |
| Infrastructure | `CategoryRepositoryTests`: os testes migrados (quantidade e saldo por categoria, só o mês pedido, transação no primeiro e no último instante do mês, filtro de uso nos dois sentidos, `HasTransactions` independente do mês, cada ordenação nos dois sentidos, sem resultado); busca sem acento e sem diferenciar maiúsculas, e `%`/`_` como texto; "agua, Agua, água, Água, Banana" por nome (cenário 9); desempates por nome, data de criação e id (FR-015); quantidade, saldo e `HasTransactions` iguais em qualquer página (cenário 10); percorrer as páginas em cada ordenação dá a lista completa (SC-001 da 005) |
| Application | `ListCategoriesUseCaseTests`: o input vira a `CategoryListQuery` certa (nome aparado, branco como nulo, mês em UTC, campo e direção, padrão nome crescente); a página chega ao repositório; `CanDelete = !HasTransactions`; saída paginada |
| WebAPI | `CategoriesControllerTests`: resposta `{ items, total }`; `page` e `pageSize` repassados; `pageSize=101` → 400; `orderBy=invalid` e `orderBy=99` → 400 (FR-006 da 005); adaptação dos existentes |

### Riscos

- **Ordem por nome diferente da de antes** em nomes que diferem só por acento ou maiúscula (aceito na spec).
- **Consumidores atuais quebram** ao ler a resposta como array, até se adaptarem (exceção à B2).
- **Custo das subconsultas:** duas subconsultas por categoria, mais a de existência. Se o T011 não cumprir o SC-006, o primeiro passo é um índice composto `(CategoryId, Date)`, por migration com `Down()`.

### Tarefas

As tarefas abaixo dependem das peças comuns da 005 (T002, T004, T006 e T009 de lá). As citações de linha desta seção são conferidas ao implementar.

- [X] T001 Teste: `CategoryRepositoryTests` (testes migrados, busca, ordem pt-BR, desempates, valores por página e páginas)
- [X] T002 Implementar: `CategoryListQuery`, `CategorySortField`, `CategoryUsage`, `ICategoryRepository.ListWithUsageAsync` e `CategoryRepository.ListWithUsageAsync`, removendo `GetAllAsync(string?)`
- [X] T003 Teste: `ListCategoriesUseCaseTests` (tradução do input, página, conversão da saída)
- [X] T004 Implementar: `ListCategoriesInput.Page` e `ListCategoriesUseCase` sem `ITransactionRepository`
- [X] T005 Contrato: `contracts/categories-api.yaml` 2.0.0, com o envelope e os parâmetros por `$ref` ao contrato comum, a ordem pt-BR com os desempates, a quebra e o caminho de migração
- [X] T006 Teste: `CategoriesControllerTests` (envelope, página, 400, `orderBy=99`) e adaptação dos existentes
- [X] T007 Implementar: `CategoriesController.List`
- [X] T008 `dotnet test` com as quatro suítes verdes e o build sem avisos novos
- [X] T009 Verificar o SC-007: num banco populado, comparar a quantidade, o saldo e o `CanDelete` de cada categoria (sem mês e com um mês) entre a versão anterior (`fb50e15`) e a nova, e registrar aqui
- [X] T010 Acrescentar à seção "Decisões" original deste plano uma nota de que a agregação em memória foi substituída nesta alteração
- [X] T011 Medir o SC-006 (50 categorias e 10.000 transações, página de 10, com e sem mês, em cada ordenação, mediana de 20 requisições) e registrar aqui
- [X] T012 Atualizar os documentos vivos (obrigatória): em `docs/dominio/categoria.md`, os derivados calculados no banco (trocar a citação de `ListCategoriesUseCase.cs:13`), a listagem paginada e a ordem por nome pt-BR com os desempates; no `docs/api.md`, conferir a exceção em "Compatibilidade"; no `back/AGENTS.md` (Restrições técnicas, Performance), registrar que a listagem de categorias também agrega e ordena no banco

### Execução

- **T001:** os 3 testes de busca e os 9 de `ListCategoriesUseCaseTests` que dependiam do cálculo em memória (`:22` a `:205` de `fb50e15`) passaram para `CategoryRepositoryTests`, com os mesmos dados e asserções. O fixture deixou de semear duas categorias para a classe toda: cada teste prepara as suas num banco truncado, como em contas e transações. No caso de uso ficaram a tradução do input e a conversão da saída.
- **Desempate pelo id:** a primeira versão do teste de empate total passava mesmo sem `ThenById`, porque o EF insere um lote já ordenado pela chave. Os testes de empate (aqui, em contas, em transações e nas peças comuns) passaram a gravar uma linha por vez, do maior id para o menor. Com isso, a mutação sem `ThenById` faz os 6 casos daqui falharem.
- **T008:** 597 testes verdes (Domain 80, Application 190, Infrastructure 196, WebAPI 131). O único aviso de build, CS8765 em `ValueObject.cs:18`, já existia.
- **T009 (SC-007):** num PostgreSQL descartável (Docker, porta 5499, sem tocar em `back/.data`), com as migrations aplicadas pelo serviço `migrate` e 50 categorias (5 sem transações), 20 contas e 10.000 transações espalhadas pelos 12 meses de 2026. API em `Release` no host. Mediana de 20 requisições, depois de 5 de aquecimento. A versão anterior (`fb50e15`, num worktree temporário) e a nova, lado a lado no mesmo banco, deram a mesma quantidade, o mesmo saldo e o mesmo `canDelete` para todas as categorias, sem mês, com março de 2026, só as em uso e só as sem uso em março. A nova foi percorrida de 10 em 10, sem repetição.
- **T011 (SC-006):** no mesmo banco, a página de 10 respondeu entre 5,1 e 8,8 ms de mediana (máximo de 20,6 ms) em cada ordenação, com e sem mês, contra 16,4 a 21,0 ms da lista inteira da versão anterior. A meta de 200 ms está cumprida, e o índice composto não foi necessário.

## Alteração de 2026-12-25: criar e editar devolvem só o que é da categoria

**Spec**: FR-019, FR-020, cenário 11, SC-008 · **Contrato**: [contracts/categories-api.yaml](./contracts/categories-api.yaml) (3.0.0)

### Conferência com as regras

- Camadas (B1): mudam só `CreateCategoryOutput` e `UpdateCategoryOutput`, no `Application`. Casos de uso, controller e consultas ficam como estão.
- Compatibilidade da API (B2): **incompatível**. As respostas do `POST` e do `PUT` de `api/categories` perdem `transactionCount`, `balance` e `canDelete`. Exceção à B2 aprovada pelo usuário em 2026-12-25: sai sem versionar a rota, e o caminho de migração é o consumidor ler esses valores na listagem.
- Performance (III): nenhuma consulta nova nem alterada.

### Mudanças

- **Aplicação**: `CreateCategoryOutput` e `UpdateCategoryOutput` ficam com `Id`, `CreatedAt`, `UpdatedAt`, `Name` e `Color`. `ListCategoriesItemOutput` não muda.
- **API**: só o corpo dessas duas respostas e os schemas delas no OpenAPI.

### Decisões

- **Tirar os campos, e não calcular os valores certos:** calcular pediria mais uma consulta em cada edição, para um dado que a listagem já dá.
- **Tirar também na criação**, onde os zeros são verdadeiros: manter os campos só nela daria duas formas para a mesma categoria e um valor que deixa de valer na primeira transação.
- **Um `Output` para cada caso de uso**, embora os dois fiquem iguais: é a regra do projeto, para uma mudança num não alterar o JSON do outro.

### Testes previstos

| Camada | Testes |
| --- | --- |
| WebAPI | `CategoriesControllerTests`: o JSON da criação e o da edição têm exatamente `id`, `createdAt`, `updatedAt`, `name` e `color` (FR-019), e o do item da lista continua com os três campos (SC-008). `OpenApiDocumentTests`: o mesmo nos schemas gerados |

### Riscos

- **Um consumidor que leia esses campos** na resposta passa a não encontrá-los (exceção à B2). Eles já não diziam a verdade depois de uma edição.

### Tarefas

- [X] T013 Teste: `CategoriesControllerTests` e `OpenApiDocumentTests`, vistos falhar (FR-019, SC-008)
- [X] T014 Implementar: `CreateCategoryOutput` e `UpdateCategoryOutput`
- [X] T015 Suíte completa verde, build sem avisos e nenhuma migration pendente
- [X] T016 Atualizar os documentos vivos (obrigatória): em `docs/api.md`, a regra sobre as respostas do `POST` e do `PUT` e a exceção em "Compatibilidade". `docs/dominio/` não muda, porque o que a resposta traz não é regra da entidade

## Alteração de 2026-12-25: excluir com transações

**Spec**: cenários 4 e 13 a 19, FR-009, FR-021 a FR-028, SC-003, SC-009 a SC-012 · **Contrato**: [contracts/categories-api.yaml](./contracts/categories-api.yaml) (3.1.0)

É parte de uma entrega única com as contas: a conferência com as regras, as decisões, os riscos e as tarefas estão no [plano das contas](../004-contas/plan.md#alteração-de-2026-12-25-excluir-com-transações).
