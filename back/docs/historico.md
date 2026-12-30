# Documentos antigos

O que mudou de nome desde que as pesquisas e os relatórios de bug mais antigos foram escritos. Serve só para lê-los; as regras de hoje estão no [`AGENTS.md`](../AGENTS.md) do projeto e no da raiz.

## Regras

Os documentos anteriores a 2026-10-04 citam os princípios da constituição 1.0.0 do projeto, removida em `ecf5781` (`git show ecf5781^:back/.specify/memory/constitution.md`):

| Constituição 1.0.0 | Hoje |
| --- | --- |
| I (compatibilidade da API) | IV e B2 |
| II (fronteiras) | V e B1 |
| III (migrations) | B3 |
| IV (testes) | I |

## Pastas e arquivos

- **`specs/` e `bugs/`:** hoje `docs/features/` e `docs/bugs/`.
- **Skills `speckit-*`:** o fluxo antigo, trocado pelas skills `feature` e `bug`.
- **`tasks.md`, `quickstart.md`, `data-model.md` e `checklists/`:** removidos na conversão de 2026-11-09. Estão no histórico do git, por exemplo em `8b26163`. Os `plan.md` convertidos de features já entregues não têm tarefas.
- **`UseFixedJsonErrors` e `InvalidJsonBodyTests`:** hoje `UseInvalidRequestAnswers` e `InvalidRequestTests` (feature 007), com outras mensagens.
- **Consultas das listagens:** até 2026-12-30, `ListWithBalancesAsync`, `ListWithUsageAsync` e `ListAsync` ficavam nos repositórios das entidades. Hoje estão em `IAccountQueries`, `ICategoryQueries`, `ITransactionQueries` e `IImportLayoutQueries`, no `Application`, com os tipos delas e com `Page` e `PagedResult`.
- **`Infrastructure/Reports` e as extensões de paginação e ordenação de `Infrastructure/Repositories`:** hoje em `Infrastructure/Queries`. Os testes das listagens saíram de `*RepositoryTests` para `Queries/*QueriesTests`.
- **`AccountSortField`, `BalanceSign`, `CategorySortField`, `TransactionSortField` e `TransactionKind`:** hoje `AccountOrderField`, `AccountBalanceSign`, `CategoryOrderField`, `TransactionOrderField` e `TransactionType`.
- **Relatórios de bug anteriores a 2026-11-09:** são pastas `<slug>/` com `assessment.md`, `fix.md` e `test.md`.
