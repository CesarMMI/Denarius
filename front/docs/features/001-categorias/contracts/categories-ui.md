# Contratos: Gestão de categorias

## API consumida

Definida pelo back em
[`back/docs/features/001-categorias/contracts/categories-api.yaml`](../../../../../back/docs/features/001-categorias/contracts/categories-api.yaml)
(não copiada nem alterada aqui). Toda requisição passa pelo `CategoriesService`
(`front/src/app/categories/services/categories.service.ts`); `{apiUrl}` vem de `src/environments/`.

| Método do service     | Requisição                                                                                                                                                                                                  | Resposta usada                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `list(filters, sort)` | `GET {apiUrl}/categories[?name=…][&withTransaction=true\|false][&dateRef=YYYY-MM-DD][&orderBy=name\|transactionCount\|balance&asc=true\|false]` — devolve `{ url, params }` para o `httpResource` da página | `200` `Category[]`                                 |
| `create(input)`       | `POST {apiUrl}/categories` com `{ name, color }`                                                                                                                                                            | `201` (corpo ignorado; a página recarrega a lista) |
| `update(id, input)`   | `PUT {apiUrl}/categories/{id}` com `{ name, color }`                                                                                                                                                        | `200` (corpo ignorado; a página recarrega a lista) |
| `delete(id)`          | `DELETE {apiUrl}/categories/{id}`                                                                                                                                                                           | `204`                                              |

Erros: `400` e `404` chegam como `ProblemDetails`, e a página mostra o `detail`; o `500` do back também traz um
`detail` genérico. Só sem `ProblemDetails` (por exemplo, sem conexão) a página usa os seus textos.

Desvios conhecidos do back, com destino fora desta feature (ver a tabela de desvios do [plan](../plan.md#desvios-conhecidos-trabalho-de-outros-fluxos-não-desta-feature)):

- **`dateRef`**: o contrato declara `format: date-time`; o front envia `YYYY-MM-DD` (o dia 1 do mês), que o back
  aceita e testa (`back/tests/Denarius.WebAPI.Tests/Categories/CategoriesControllerTests.cs:211`). Só de documentação
  do contrato; corrigido pelo fluxo de bugs no back (D3 da pesquisa), sem mudança no front.
- **`name`**: o contrato deixa a diferenciação de maiúsculas "a cargo do banco"; a spec (FR-017) pede que não
  diferencie maiúsculas e continue diferenciando acentos. Desvio do back, com destino num ciclo do back.

## UI exposta

- **Rota** `/categories`, pública, carregada sob demanda (`loadChildren` em `app.routes.ts` → `loadComponent` da
  `CategoriesPage`), com o item "Categorias" (ícone `sell`) em terceiro no menu, depois de "Relatórios" e "Transações".
- **Endereço gerado** pelo link da quantidade: `/transactions?categoryId=<id>`, com `&month=YYYY-MM` quando há um
  mês escolhido (FR-004). Quem recebe esse endereço é a [002-transacoes](../../002-transacoes/spec.md).
- **Módulos que outras features importam**: `services/categories.service.ts`, `types/category.ts` e
  `testing/category-fixture.ts` são importados por `transactions/`, com exceção à F1 registrada no plan da 003, até um
  ciclo de refatoração movê-los para `shared/` (D5 da pesquisa).

### Cabeçalho da página (`app-page-header`, título "Categorias")

| Controle                                     | Nome acessível / dica                        | Ação                                                            |
| -------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------- |
| Botão de ícone `refresh`                     | "Recarregar" / "Recarregar"                  | `categories.reload()`                                           |
| Botão de ícone `filter_alt`/`filter_alt_off` | "Exibir filtros"/"Ocultar filtros" (as duas) | Alterna `filtersVisible`                                        |
| `app-sort-menu`                              | "Ordenar: <opção>" (as duas)                 | Seis opções `menuitemradio`, a em uso com `aria-checked="true"` |
| Botão "Nova categoria" (`add`)               | texto visível                                | Abre o diálogo sem dados                                        |

### Componentes (inputs → outputs), todos de apresentação

| Componente                                   | Inputs                                          | Outputs                                     | Observações                                                                                                                                                                                    |
| -------------------------------------------- | ----------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app-categories-filters`                     | `filters` (`model.required<CategoryFilters>`)   | `filtersChange` (two-way)                   | "Nome" com debounce de 300 ms ou na saída do campo; "Limpar nome", "Limpar transações no período" e, pelo `app-month-field clearable`, "Limpar mês" só com o filtro preenchido                 |
| `app-categories-table`                       | `categories: Resource<Category[] \| undefined>`; `month: Date \| null`; `deleting: ReadonlySet<string>` | `edit: Category`, `delete: Category`        | Colunas `name`, `transactionCount`, `balance`, `actions`; o link da quantidade leva o `month`; o `delete` só é emitido com `canDelete` e não é emitido para a linha em exclusão, que mostra um spinner e desabilita "Editar" e "Excluir" |
| `app-category-form` (diálogo do `MatDialog`) | `MAT_DIALOG_DATA: Category \| undefined`        | `afterClosed(): CategoryInput \| undefined` | Título "Nova categoria"/"Editar categoria"; "Cancelar" (`mat-dialog-close`) e "Salvar" (submit)                                                                                                |

### Componentes compartilhados usados (`front/src/app/shared/`)

| Componente          | Contrato usado aqui                                                    |
| ------------------- | ---------------------------------------------------------------------- |
| `app-page-header`   | `text` + ações projetadas                                              |
| `app-sort-menu`     | `options: SortOption[]`, `sort` (`model.required<Sort>`)               |
| `app-month-field`   | `value` (`model<Date \| null>`, ligado por `[formField]`), `clearable` |
| `[appMatChipColor]` | cor `#RRGGBB` → tons 90/30 em `light-dark(…)`                          |

### Mensagens (`MatSnackBar`)

| Situação                           | Texto                                                      | Ação       | Duração |
| ---------------------------------- | ---------------------------------------------------------- | ---------- | ------- |
| Criação aceita                     | "Categoria criada."                                        | —          | 3 s     |
| Edição aceita                      | "Categoria salva."                                         | —          | 3 s     |
| Exclusão aceita                    | "Categoria excluída."                                      | "Desfazer" | 5 s     |
| Desfazer aceito                    | "Categoria restaurada."                                    | —          | 3 s     |
| Falha ao criar, editar ou desfazer | `detail` da API ou "Não foi possível salvar a categoria."  | "Fechar"   | 5 s     |
| Falha ao excluir                   | `detail` da API ou "Não foi possível excluir a categoria." | "Fechar"   | 5 s     |

As mensagens são exibidas como texto: `MatSnackBar.open` recebe uma string, que o `SimpleSnackBar` do Material mostra
por interpolação (garantia do Material, sem teste próprio). Um `detail` vazio (`""`) apareceria como mensagem vazia,
porque o texto da página só entra quando o `detail` não existe; o back de hoje não produz esse caso.

## Alteração de 2026-11-16: paginação

Vale sobre as tabelas acima, segundo o contrato `categories-api.yaml` 2.0.0 e a [005](../../005-paginacao/spec.md).

| Método do service           | Requisição                                                                                      | Resposta usada                 | Quem chama                                          |
| --------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------- |
| `list(filters, sort, page)` | a de antes, mais `&page=N&pageSize=10\|25\|50\|100`                                            | `200` `PagedList<Category>`    | `httpResource` da página                            |
| `listAll()`                 | `GET {apiUrl}/categories?orderBy=name&asc=true&page=N&pageSize=100`, de N=1 até cobrir o total | todas as `Category`, por nome  | Página de transações (exceção à F1 do plan da 002) |

- **Endereço**: `/categories` aceita `?page=N&pageSize=…` (`shared/paging/url-paging.ts`).
- **Página**: `app-list-paginator` abaixo de `app-categories-table`, dentro do cartão, com só as linhas (`.rows`) rolando.
- **`app-categories-table`**: `categories: Resource<PagedList<Category> | undefined>`, e mostra os `items`.

## Alteração de 2026-11-29: peças compartilhadas

- **Módulos compartilhados**: `Category`, `CategoryInput` e `buildCategory` estão em `shared/categories/` (`category.ts` e `category-fixture.ts`), e nenhuma outra feature importa de `categories/`. Isso encerra a exceção à F1 da seção "Módulos que outras features importam", acima.
- **`listAll()`**: sai do `CategoriesService` e vai para o `CategoryListService` (`shared/categories/category-list.service.ts`), com a mesma requisição e a mesma resposta da tabela da alteração de 2026-11-16. O `CategoriesService` fica com `list`, `create`, `update` e `delete`.

## Alteração de 2026-12-25: excluir com transações

Vale sobre as tabelas acima, segundo o contrato `categories-api.yaml` 3.1.0. A página de contas usa as mesmas peças, com os textos trocados para conta ([004](../../004-contas/spec.md), FR-020).

| Método do service       | Requisição                                                                                                | Resposta usada |
| ----------------------- | --------------------------------------------------------------------------------------------------------- | -------------- |
| `delete(id, choice?)`   | `DELETE {apiUrl}/categories/{id}`, com `?deleteTransactions=true` ou `?moveTransactionsTo=<id>` na escolha | `204`          |
| `countTransactions(id)` | `GET {apiUrl}/transactions?categoryId=<id>&page=1&pageSize=1`                                             | só o `total`   |

- **`app-categories-table`**: `delete` é emitido em qualquer linha, com ou sem transações, menos na que está em exclusão.
- **`rowDeletion`** (`shared/delete-with-transactions/row-deletion.ts`): conduz a exclusão, do clique ao resultado. A página lhe entrega a lista, a seleção, as chamadas dos services, os textos e o botão "Recarregar", e chama `cancel()` ao abrir o formulário e em toda recarga que ela mesma pede: "Recarregar" e depois de criar, editar ou restaurar. O "Desfazer" já cancela por conta própria.
- **`app-delete-with-transactions-dialog`** (diálogo do `MatDialog`): recebe o nome, a quantidade, os destinos, os avisos e o `delete(choice)`; `afterClosed()` devolve `true` quando a linha saiu ou a tela estava desatualizada, e nada ao cancelar.

| Situação                                    | Texto                                                                        | Ação     | Duração |
| ------------------------------------------- | ---------------------------------------------------------------------------- | -------- | ------- |
| Transações movidas                          | "Categoria excluída. Transações movidas para <destino>."                     | —        | 3 s     |
| Transações excluídas junto                  | "Categoria e transações excluídas."                                          | —        | 3 s     |
| Falha ao buscar a quantidade ou os destinos | "Não foi possível buscar as transações da categoria. Tente novamente."       | "Fechar" | 5 s     |
| Destino que não existe mais (400)           | `detail` da API ("Categoria de destino não encontrada.")                     | "Fechar" | 5 s     |
| Categoria que não existe mais (404)         | "A categoria já tinha sido excluída. Confira as transações."                 | "Fechar" | 5 s     |
