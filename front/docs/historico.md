# Documentos antigos

O que mudou de nome desde que as pesquisas e os relatórios de bug mais antigos foram escritos. Serve só para lê-los; as regras de hoje estão no [`AGENTS.md`](../AGENTS.md) do projeto e no da raiz.

## Regras

Os documentos anteriores a 2026-10-04 citam os princípios da constituição 1.0.0 do projeto, removida em `ecf5781` (`git show ecf5781^:front/.specify/memory/constitution.md`):

| Constituição 1.0.0 | Hoje |
| --- | --- |
| I (compatibilidade da API) | IV e F2 |
| II (fronteiras) | V e F1 |
| III (migrations) | F3 |
| IV (testes) | I |

## Pastas e arquivos

- **`specs/` e `bugs/`:** hoje `docs/features/` e `docs/bugs/`.
- **Skills `speckit-*`:** o fluxo antigo, trocado pelas skills `feature` e `bug`.
- **`tasks.md`, `quickstart.md`, `data-model.md` e `checklists/`:** removidos na conversão de 2026-11-09. Estão no histórico do git, por exemplo em `8b26163`. Os `plan.md` convertidos de features já entregues não têm tarefas.
- **Relatórios de bug anteriores a 2026-11-09:** são pastas `<slug>/` com `assessment.md`, `fix.md` e `test.md`.
- **`recipes.md` da skill `write-front-tests`:** removido em 2026-12-27 (R47). O que só ele dizia está na própria skill.
- **Contratos de tela (`contracts/*-ui.md` das features 001 a 003):** removidos em 2026-12-28, porque repetiam a spec e o código, e dois descreviam controles que já não existiam. A última versão é a do commit `e006101`. O contrato da API continua no back.
- **`account-form` e `category-form`:** juntados em 2026-12-27 (R64) no `shared/name-color-form`. O salvar, o restaurar e o mostrar erro das páginas foram para o `shared/row-saving`.
- **`ColorsService` (`shared/colors`) e `public/data/default-colors.json`:** removidos em 2026-12-27 (R66). A paleta é uma constante do `shared/name-color-form`.
- **`DateUtils.toDateKey`:** hoje `DateUtils.toApiDate` (R67).
- **Números nos relatórios de bug:** os das features já são os de hoje (001 categorias, 002 transações, 003 relatórios), e as citações de linha em `spec.md` foram remapeadas uma vez, ou removidas quando a seção deixou de existir; podem não bater com a spec de hoje.
