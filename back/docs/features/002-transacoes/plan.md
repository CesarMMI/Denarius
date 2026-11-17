# Plano: Gestão de transações

**Spec**: [spec.md](./spec.md) · **Entregue em**: `aad5ed3` (filtros e ordenação), `401eeea` (consulta no banco) · **Contrato**: [contracts/transactions-api.yaml](./contracts/transactions-api.yaml) (1.3.0)

## Conferência com as regras

- Camadas (B1): `Transaction` se autovalida no `Domain`; os casos de uso Create, Update, Delete e List ficam no `Application`, e Create e Update checam a categoria por `ICategoryRepository`. A consulta da lista fica no `Infrastructure`, atrás de `ITransactionRepository.ListAsync(TransactionListQuery)`, com os tipos da consulta no `Domain`; o `Application` não vê EF.
- Compatibilidade da API (B2): os filtros e a ordenação entraram como parâmetros de query opcionais, e a chamada sem eles segue devolvendo tudo. Levar a consulta ao banco não muda rotas, parâmetros, status nem `ProblemDetails`; o contrato foi para a 1.3.0, aditivo.
- Migrations (B3): `AddTransaction` (`Down()` com `DropTable`), `AddTransactionDateIndex` e `AddPortugueseCollation`. Esta cria a collation `pt_br_icu`; o `Down()` gerado pelo Npgsql já traz o `DROP COLLATION`, e `Up()` e `Down()` foram aplicados, revertidos e reaplicados numa base descartável.
- Segurança (II): o texto buscado vai como parâmetro (`Unaccent`/`Contains` do EF), o nome da collation é constante, nenhum parâmetro de entrada novo e nada de descrição ou busca em log (FR-021).
- Performance (III): filtros e ordenação no banco, `AsNoTracking()` e índices em `Date` e `CategoryId`; busca e tipo não ganham índice sem medição. Meta: SC-008.
- Dependência nova: nenhuma. A extensão `unaccent` veio da correção da [busca de categorias](../../bugs/busca-de-nome-diferencia-maiusculas/fix.md).

## Mudanças

- **Domínio**: `Transaction`, `ITransactionRepository`, `TransactionListQuery` (com `TransactionKind` e `TransactionSortField`). Regras em [docs/dominio/transacao.md](../../dominio/transacao.md).
- **Aplicação**: `Create`, `Update`, `Delete` e `List` em `UseCases/Transactions`. O `ListTransactionsUseCase` só traduz o input na consulta (trim, branco vira nulo, tipo, campo, direção, mês em intervalo UTC) e monta o output. O `GET` por id foi retirado em `085573b`.
- **Infraestrutura**: `TransactionRepository.ListAsync`; `HasCollation("pt_br_icu", ...)` no `DenariusDbContext`; migration `AddPortugueseCollation`. Tabela `Transactions` com FK `Restrict` para `Categories.Id` e índices não únicos em `Date` e `CategoryId`.
- **API**: `TransactionsController` com `GET` (lista), `POST`, `PUT /{id}` e `DELETE /{id}`; erros pelo `GlobalExceptionHandler` (convenções em [docs/api.md](../../api.md)).

## Decisões

Alternativas e medições em [research.md](./research.md).

- **Consulta no banco**: busca, mês, tipo, categoria e ordenação viram uma consulta SQL num método novo do repositório, em vez de carregar tudo e filtrar em memória.
- **Busca sem acentos**: `unaccent`, como a busca de categorias.
- **Ordem alfabética**: collation ICU pt-BR declarada em migration, para a ordem não depender do ambiente (FR-018). Pede PostgreSQL com ICU; sem ele a migration falha explicitamente.
- **Mês**: intervalo meio-aberto `[início, início do mês seguinte)`.
- **Índices**: os de `Date` e `CategoryId` bastam; busca e tipo ficam sem índice até haver medição (FR-019).
- **Ordem de implantação**: a migration vai antes do código novo, porque `COLLATE "pt_br_icu"` sem a collation responde `500`; reverter a migration com o código novo no ar também quebra a lista.

## Testes previstos

Escritos antes do código; os testes antigos de `ListTransactionsUseCaseTests` passaram a simular `ListAsync`, sem perder asserção.

- **Domain** (`TransactionTests`): validação de data, valor e descrição (FR-002 a FR-007).
- **Application**: Create, Update, Delete (incluindo categoria e transação inexistentes) e List, com a tradução do input em consulta e o mapeamento do output (FR-001 a FR-012).
- **Infrastructure** (`TransactionRepositoryTests`, Testcontainers): busca (acentos, caixa, `%`, `_`, `\`, nulos), mês (00:00 do dia 1 e 23:59:59,999 do último), tipo, categoria, combinação, cada campo de ordenação nas duas direções com desempates, posição das sem descrição, ordem "agua, Agua, água, Água, Banana" (FR-013 a FR-018, SC-007, SC-009). `PortugueseCollationMigrationTests`: aplicar, reverter e reaplicar.
- **WebAPI** (`TransactionsControllerTests`): binding da query, 400 para parâmetro inválido e formato da lista inalterado (FR-020, SC-010).

## Verificação

1. `dotnet test` com as quatro suítes verdes (os testes de repositório exigem Docker).
2. Com a API no ar, criar uma transação em `POST /api/transactions` (`201` e `Location`), listá-la com `GET /api/transactions` e com filtros (`description`, `dateRef`, `type`, `categoryId`, `orderBy`, `asc`), editar com `PUT` (descrição em branco vira `null`) e excluir com `DELETE`; `type=invalid` responde `400` com `ProblemDetails`.
3. SC-008: medido em 2026-10-11 com 10.000 transações, 200 no mês e 200 na categoria, e API em `Release`: 31,5 para 4,4 ms (mês, 7,2 vezes) e 32,3 para 4,3 ms (categoria, 7,5 vezes), detalhes em [research.md](./research.md#medição-de-base-e-de-depois).

## Alteração de 2026-11-16: paginação e ordenação

**Spec**: FR-018, FR-022, FR-023, SC-011 · **Contrato**: [contracts/transactions-api.yaml](./contracts/transactions-api.yaml) (3.0.0) · **Peças comuns**: [005-paginacao-e-ordenacao](../005-paginacao-e-ordenacao/plan.md)

### Conferência com as regras

- Camadas (B1): `ITransactionRepository.ListAsync` recebe a `Page` e devolve um `PagedResult<Transaction>`; o caso de uso só repassa a página e converte o resultado; o controller liga o `PageQuery`.
- Compatibilidade da API (B2): **incompatível**. O corpo do `GET api/transactions` passa de array a `{ items, total }`. Exceção à B2 aprovada pelo usuário em 2026-11-13 e confirmada em 2026-11-16: sai sem versionar a rota. O contrato vai para 3.0.0, e o caminho de migração é o consumidor ler `items`. Os demais parâmetros, os status e o `ProblemDetails` não mudam.
- Migrations (B3): nenhuma.
- Segurança (II): `page`/`pageSize` validados pelo `PageQuery`; o FR-021 (nada de descrição ou busca em log) continua valendo.
- Performance (III): SC-011. A contagem roda sobre a mesma consulta da página (inclusive a junção da ordenação por nome da categoria, que não tem meta própria pelo FR-019), e a página usa `LIMIT`/`OFFSET` sobre os índices existentes (`Date`, `CategoryId`, `AccountId`). Medição em T009.

### Mudanças

- **Domínio**: `ITransactionRepository.ListAsync(TransactionListQuery, Page)` → `Task<PagedResult<Transaction>>`.
- **Infraestrutura**: `TransactionRepository.ListAsync` (`TransactionRepository.cs:16`) aplica `ThenById` depois dos desempates atuais, nos dois caminhos (o normal e o da ordenação por nome da categoria, `:70`), troca o `OrderBy` privado (`:61`) pelo comum e termina em `ToPagedResultAsync`.
- **Aplicação**: `ListTransactionsInput` ganha `Page` (`PageInput`, padrão página 1 com 10); `IListTransactionsUseCase` devolve `PagedOutput<TransactionOutput>`.
- **API**: `TransactionsController.List` ganha `[FromQuery] PageQuery` e devolve `PagedOutput<TransactionOutput>`. O padrão `orderBy=date` e `asc=false` não muda.

### Decisões

- **Testes existentes da listagem** (`TransactionRepositoryTests`, `ListTransactionsUseCaseTests`, `TransactionsControllerTests`) passam a pedir uma página que cabe todos os itens e a ler `Items`, sem perder asserção, como na alteração de 2026-10-11.
- **`GetAllAsync`** continua no repositório: esta alteração não o usa, e removê-lo não faz parte dela.

### Testes previstos

| Camada | Testes |
| --- | --- |
| Infrastructure | `TransactionRepositoryTests`: empate total desfeito pelo id em cada ordenação, inclusive por nome da categoria (FR-023 e FR-007 da 005); para cada ordenação e direção, percorrer as páginas dá a lista completa (SC-001 da 005); `Total` com filtros combinados |
| Application | `ListTransactionsUseCaseTests`: a página do input chega ao repositório; sem página, vale 1 e 10; a saída traz os itens convertidos e o total |
| WebAPI | `TransactionsControllerTests`: resposta `{ items, total }`; `page` e `pageSize` repassados; sem eles, 1 e 10; `pageSize=101` → 400; `orderBy=99` → 400 (FR-006 da 005) |

### Riscos

- **Consumidores atuais quebram** ao ler a resposta como array, até se adaptarem (exceção à B2).

### Tarefas

As tarefas abaixo dependem das peças comuns da 005 (T002, T004, T006 e T009 de lá).

- [X] T001 Teste: `TransactionRepositoryTests` (desempate pelo id, páginas e total) e adaptação dos testes existentes de `ListAsync`
- [X] T002 Implementar: assinatura de `ITransactionRepository.ListAsync` e `TransactionRepository.ListAsync` com as peças comuns
- [X] T003 Teste: `ListTransactionsUseCaseTests` (página e saída paginada)
- [X] T004 Implementar: `ListTransactionsInput.Page` e `ListTransactionsUseCase`
- [X] T005 Contrato: `contracts/transactions-api.yaml` 3.0.0, com o envelope e os parâmetros por `$ref` ao contrato comum, a quebra e o caminho de migração; a descrição da 2.0.0 passa a falar só em consumidor
- [X] T006 Teste: `TransactionsControllerTests` (envelope, página, 400, `orderBy=99`) e adaptação dos existentes
- [X] T007 Implementar: `TransactionsController.List`
- [X] T008 `dotnet test` com as quatro suítes verdes e o build sem avisos novos
- [X] T009 Medir o SC-011 (10.000 transações, página de 10 sem filtros, ordem padrão, mediana de 20 requisições) e registrar aqui
- [X] T010 Atualizar os documentos vivos (obrigatória): em `docs/dominio/transacao.md`, a listagem paginada, o desempate final pelo id e a ordem alfabética remetendo à seção "Ordenação" do `docs/api.md`; no `docs/api.md`, conferir a exceção registrada em "Compatibilidade"

### Execução

- **Desempate pelo id:** o teste de empate total grava uma transação por vez, do maior id para o menor, porque com um lote o EF já as insere na ordem da chave e o teste passava sem `ThenById`. Com a mudança, a mutação sem `ThenById` faz os casos de empate falharem.
- **Testes de SQL:** `ListAsync_RunsTheFiltersAndTheOrderingInTheDatabase` e `ListAsync_JoinsTheCategoriesOnlyWhenOrderingByCategoryName` passaram a ver dois comandos, a contagem e a página. As asserções de antes valem para o comando da página, e a contagem também não leva o texto buscado.
- **T009 (SC-011):** num PostgreSQL descartável (Docker, porta 5499, sem tocar em `back/.data`), com as migrations aplicadas pelo serviço `migrate` e 50 categorias (5 sem transações), 20 contas e 10.000 transações espalhadas pelos 12 meses de 2026. API em `Release` no host. Mediana de 20 requisições, depois de 5 de aquecimento. A primeira página de 10, sem filtros e na ordem padrão, respondeu em 4,6 ms de mediana (máximo de 8,0 ms), contra 31,1 ms da lista inteira da versão anterior (`fb50e15`). A meta de 200 ms está cumprida.
