---
name: scaffold-feature
description: Use when adding a new feature/screen to the Denarius Angular front (e.g. Accounts, Budgets, Goals) that lists an API resource in a table with filters, sort and a create/edit dialog — the page + filters + table + form + service + types + routes + sidenav link set that `categories/` and `transactions/` follow, with the infinite scroll, row selection, column sort and counter of `shared/paging/`. Also use when adding one of those pieces to an existing feature (e.g. "add filters to the X page", "add a form dialog for Y"), or when the user asks in Portuguese for "nova tela", "nova página", "CRUD de X no front", "listagem de X".
---

# Scaffold Feature

## Overview

The front is Angular 21 + Material 3, standalone, zoneless, tested with Vitest + jsdom. Every feature is a lazy-loaded folder with the same files, and `categories/` is the reference the user fixed and asked to replicate; `transactions/` is the same pattern plus other features' lists (categories, accounts) feeding the table, filters and form. Copy their shape — don't invent a new one.

The lists load in batches of 50 as the rows scroll (infinite scroll, no paginator), with a checkbox column to select rows, sorting by the column headers, the filters always in view, a sticky header and a counter under the rows. The pieces are in `shared/paging/` (`infinite-list`, `list-selection`, `list-more`, `list-counter`); `front/docs/design.md` ("Listas com rolagem infinita") says how they look and behave, and `front/docs/features/005-paginacao/spec.md` has the rules. `mat-paginator` (`list-paginator`, `url-paging`) is only for the import layouts and preview: don't use it in a new list.

The user wants the front **as simple as possible** and **leaning on Angular Material**: Material components and `--mat-sys-*` tokens before any custom HTML/CSS/TS, desktop layout only (no responsive/mobile code), fewer files and less indirection. If something looks like it needs a custom component, look for the Material equivalent first (`*matNoDataRow`, `matSort`, `mat-checkbox`, `matTooltip`, `MatDialog`, `MatSnackBar`...).

Colors come only from `--mat-sys-*` tokens — never a hex value in a feature's SCSS — so they follow the app's palette in light and dark mode. The theme lives in `src/material.scss` (`mat.theme` plus the global `mat.*-overrides`) using `src/material-theme.scss`, which `ng generate @angular/material:theme-color` generated: regenerate it with the CLI rather than editing it. A look that should change for every table, card or button goes in those overrides, not in the feature.

Read before starting (in `src/app/`):
- `categories/pages/categories-page/*`, `categories/components/*/*`, `categories/services/categories.service.ts`, `categories/types/*`, `categories/categories.routes.ts`, and `shared/categories/*` (the `Category` type, its fixture and the full list other features use)
- `transactions/` counterparts when the feature shows data from another feature (lookups by id, selects fed by another list)
- `app.routes.ts`, `app.ts` (sidenav links), `shared/` (`page-header`, `paging/`, `shallow-equal`, `mat-chip-color`, `date/components/month-field`, `date/utils/date-utils`)

## Before Starting

1. **Get the API contract first — it can block everything else.** If the user gave the contract in the request (e.g. the backend lives on another branch), use it as is. Otherwise open `../back/src/Denarius.WebAPI/Controllers/{Feature}Controller.cs` and `../back/src/Denarius.Application/IO/{Feature}/*.cs` (Output, Create/Update inputs, List input, `*OrderField` enum): they give the fields, the list query params, the sort fields and the error behavior.
   - **Never edit `back/`** in a front task — the user reverted that once.
   - The list must be paginated, with `page`/`pageSize` and a `{ items, total }` answer (`back/docs/api.md`, "Paginação"): the infinite list needs both.
   - If the endpoint or a needed param doesn't exist and no contract was given, stop before writing any front code. Tell the user what's missing, say what the existing API already covers, and propose a contract (routes, fields, list params, sort fields) for them to build with the backend's own `scaffold-entity` / `add-use-case` skills, run from `back/`.
2. **Propose, then confirm** with the user, deriving defaults from the contract:
   - table columns (and which are money, counts, dates)
   - filters (one per list query param; a `dateRef` param becomes the shared month field), always in view
   - sortable columns (one per `*OrderField` value; a column the API can't sort gets no sort header) and the default sort — by name A–Z when there is a name; numbers and dates start from the largest
   - form fields and validation (max lengths come from the backend validation/EF config)
   - delete rules (e.g. `canDelete` disables the button with a tooltip explaining why) and whether undo makes sense
   - sidenav label (pt-BR) and Material Symbols icon; the new link goes last
   
   When something doesn't fit the pattern (a computed column, a month that identifies the record rather than filters it, data only partly in the API), say so in the proposal instead of forcing it into the template.
3. All user-facing text is **pt-BR** (mind gender agreement: "Categoria criada." / "Transação salva." / "Orçamento criado."; "120 categorias · 3 selecionadas"); code, identifiers and comments are English.

## Files

Names below use `categories` / `category` / `Category` as placeholders — plural folder, singular entity.

```
src/app/{plural}/
├── {plural}.routes.ts                       export const {plural}Routes: Routes (loadComponent of the page)
├── types/{singular}.ts                      interface {Entity} (the API output) + type {Entity}Input = Pick<...>
├── types/{singular}-filters.ts              interface {Entity}Filters, every field optional
├── services/{plural}.service.ts (+ spec)    class {Plural}Service
├── testing/{singular}-fixture.ts            build{Entity}(overrides)
├── pages/{plural}-page/                     class {Plural}Page        app-{plural}-page
├── components/{plural}-filters/             class {Plural}Filters     app-{plural}-filters
├── components/{plural}-table/               class {Plural}Table       app-{plural}-table
└── components/{singular}-form/              class {Entity}Form        app-{singular}-form
```

Once another feature uses the entity, its type, fixture and full list move to `shared/{plural}/` (`{singular}.ts`, `{singular}-fixture.ts`, `{singular}-list.service.ts`), as `shared/categories/` and `shared/accounts/` did; `transactions/` keeps its own.

Each component folder has `.ts`, `.html`, `.scss`, `.spec.ts`. Classes have no `Component` suffix; use `templateUrl`/`styleUrl` (not inline). Formatting is Prettier (tabs, single quotes, width 120) — run it rather than hand-format.

### types

```ts
export interface Category { id: string; name: string; /* ...API output, dates as string */ createdAt: string; updatedAt: string; }
export type CategoryInput = Pick<Category, 'name' | 'color'>;
```

```ts
/** A filter left out or empty is not applied. */
export interface CategoryFilters {
	name?: string;
	withTransaction?: boolean | '';  // '' means "Todas" in a select
	/** The first day of the month. */
	month?: Date | null;
}
```

A field with a fixed set of values (a type, a status) gets its pt-BR labels next to the type, used by table, filters and form:

```ts
export type AccountType = 'checking' | 'savings' | 'wallet';
/** The name of each account type, in the order the selects offer them. */
export const accountTypeLabels: Record<AccountType, string> = { checking: 'Conta corrente', savings: 'Poupança', wallet: 'Carteira' };
export const accountTypes = Object.keys(accountTypeLabels) as AccountType[];
```

### service

`providedIn: 'root'`, relative URLs (`'{plural}'`, `` `{plural}/${id}` ``) that `appSettingsInterceptor` resolves against `apiUrl`. `list(filters = {}, sort?, page?)` returns `Observable<PagedList<{Entity}>>` from `HttpClient.get`, with `HttpParams` that skip empty filters so the API applies its defaults: month → `dateRef` via `DateUtils.toDateKey`; sort → `orderBy` (`sort.active`, which is the API's camelCase field) + `asc`; page → `page` + `pageSize`, which the page's infinite list passes. `create`/`update`/`delete` return `HttpClient` observables. Copy `categories.service.ts`.

A full list that other features use in their selects (every item, by name) goes in `shared/{plural}/{singular}-list.service.ts`, going through the pages with `fetchAllPages` (`shared/categories/category-list.service.ts`).

### page

Copy `categories-page.*`. The pieces:
- `filters = signal<{Entity}Filters>({...every key at its empty value}, { equal: shallowEqual })` and `sort = signal<Sort>(default, { equal: shallowEqual })`, so only a real change reloads
- `selection = listSelection(() => [this.filters(), this.sort()])`: a change of either clears it (every filter counts, a month included)
- `{plural} = infiniteList({ query: () => ({ filters: this.filters(), sort: this.sort() }), fetch: ({ filters, sort }, page) => this.service.list(filters, sort, page), onReloaded: (loaded) => this.selection.keep(loaded.map((x) => x.id)) })`. It asks for 50 at a time, starts over at the top when the query changes, and `reload()` brings back what was loaded (in pages of 100) without moving the scroll. It also drops the old `page`/`pageSize` from the URL. Don't keep list state by hand.
- `openForm(entity?)` opens `MatDialog` with the form and a `{Entity}FormData` of `{ entity, save: (input) => this.save(create | update, message) }`: the form calls `save` and closes only once it succeeds, so a refusal leaves it open
- `delete(entity)`: a `deleting = signal<ReadonlySet<string>>` of ids guards a second click and disables the row's actions until it leaves the list. On success it reloads and offers **Desfazer** in the snackbar, which re-creates the item (the API has no undelete) while `restoring` shows a progress bar
- `save()` returns the request: on success the snackbar (3000 ms) and a reload; on refusal `showError()` with `error.error?.detail ?? fallback` (5000 ms, `'Fechar'`) — the API's ProblemDetails `detail` is already pt-BR
- template:
  - `<app-page-header text>` projecting reload (`{plural}.reload()`) and the `matButton="filled"` "Nova X" button;
  - a `mat-card.filters` with the filters, always shown, with no show/hide button;
  - a `mat-card.table` holding `div.rows #rows` (the scroll area) and, under it, `<app-list-counter [total]="{plural}.total()" [selected]="selection.count({plural}.total())" singular plural>`. The scroll area holds the restoring `mat-progress-bar`, the table, and `<app-list-more [list]="{plural}" [scroller]="rows" itemsName>`, which asks for the next batch near the end and shows the spinner or "Tentar de novo".
- scss: identical to `categories-page.scss`:
  - only `.rows` scrolls, and the counter stays under it;
  - the sticky header takes the card's color;
  - the restoring bar sits above the header.

If the feature needs another feature's list (like transactions needs categories and accounts), add an `rxResource({ stream: () => this.{x}ListService.listAll() })` from the shared full-list service. It loads on open and on "Recarregar", not with every batch. Pass it to the table as a `Resource`, and pass a `computed` plain array (`hasValue() ? value() : []`) to the filters and the form. **`value()` throws while the resource is in error**, so always guard with `hasValue()`.

### filters

Signal Forms over a `model`: `filters = model.required<{Entity}Filters>()`, `form = form(this.filters, (path) => debounce(path.{text}!, 300))` — every change reloads the list, so text fields wait for a pause in typing. Bind with `[formField]="form.x!"`. Each `mat-form-field` uses `subscriptSizing="dynamic"`; text fields get a `search` icon prefix; selects start with a `value=""` "Todos/Todas" option; a set filter shows a `matSuffix matIconButton` close button that calls one `clear(event, filter)` method (`event.stopPropagation()` so the select doesn't open). Here `transactions-filters.ts` is the model, not `categories-filters.ts`, which still has one method per filter. Month: `<app-month-field [formField]="form.month!" clearable />`. scss: a grid with `minmax(200px, 3fr)` for the text field and `minmax(200px, 2fr)` for the others.

### table

**Inputs, outputs and state:**
- `list = input.required<{Plural}TableList>()`: an interface with the `items`, `total`, `firstLoading` and `error` signals, which is what the table reads of the page's `InfiniteList`;
- `selection = input.required<ListSelection>()`, `sort = model.required<Sort>()` and `deleting = input<ReadonlySet<string>>(new Set())`;
- `edit`/`delete` outputs;
- `columns` starting with `'select'`;
- `loadedIds = computed(...)`, `header = computed(() => this.selection().header(this.loadedIds(), this.list().total()))`, `toggleAll()` and a `trackById`.

Provide `MAT_CHECKBOX_DEFAULT_OPTIONS` with `{ clickAction: 'noop' }`: the checkboxes only show what the selection says, bound with `[checked]` and `(click)`, never `(change)`, or they drift from it.

**The table element:** `mat-table matSort matSortDisableClear` with `[dataSource]="list().items()"`, `[trackBy]`, `[matSortActive]="sort().active"`, `[matSortDirection]="sort().direction"` and `(matSortChange)="sort.set($event)"`. The header row is `*matHeaderRowDef="columns; sticky: true"`.

**The `select` column:**
- the header checkbox gets `[aria-label]` and `[matTooltip]` from `header().label`, plus `[checked]`, `[indeterminate]`, `[disabled]` and `(click)="toggleAll()"`;
- each row's checkbox is named `'Selecionar ' + name`, with `[checked]="selection().isSelected(id)"` and `(click)="selection().toggle(id)"`.

**The other columns:**
- Sortable columns get `mat-sort-header="{apiField}"` and `sortActionDescription="Ordenar por {Coluna}"`, with `start="desc"` on numbers and dates.
- Numbers and money are `align="end"` on both `th` and `td`.
- Money is `currency: 'BRL'` with `[class.negative]="x < 0"`, a global class; there is no `.positive`.
- API dates are `date: 'shortDate' : 'UTC'`.
- A category, the only thing with a color, is a `<mat-chip [appMatChipColor]>`; other values are plain text.
- Rows in `matCellDef` are untyped, so indexing a `Record` with them fails strict template checking (TS7053). Look labels up in a small method (`typeLabel(account)`).

**Actions and the no-data row:**
- An `actions` column has `matIconButton` + `matTooltip` for Editar/Excluir, disabled while the row is in `deleting()`, with a spinner in "Excluir".
- A delete that the API would refuse (`canDelete`) uses `[disabled]` + `disabledInteractive` + a tooltip saying why, guarding the click.
- A `*matNoDataRow` shows a spinner while `list().firstLoading()`, "Não foi possível carregar os/as X." while `list().error()`, and "Nenhum(a) X encontrado(a)." otherwise.

**scss:** give the row checkboxes `td.mat-column-select mat-checkbox { content-visibility: auto; contain-intrinsic-size: auto 32px; }`. With hundreds of rows loaded, this keeps the header click under 100 ms (SC-008 of `005-paginacao`).

### form

A `MatDialog` component with **Reactive Forms** (not Signal Forms — keep it like the existing forms):
- `data = inject<{Entity}FormData>(MAT_DIALOG_DATA)` holds the entity (or `undefined` to create) and the `save` callback.
- `dialogRef: MatDialogRef<{Entity}Form, {Entity}Input>`.
- A `FormGroup` of `nonNullable` controls, prefilled from the entity.
- `submit()` calls `data.save(input)` only when the form is valid, and closes with the input once the request succeeds.

Template:
- `mat-dialog-title` "Nova X"/"Editar X", and `<form id="{singular}-form">` inside `mat-dialog-content`;
- a `mat-error` per validated field;
- a `{len}/{max}` `mat-hint` on text with a max length, plus `Validators.maxLength`;
- `mat-dialog-actions` with "Cancelar" (`mat-dialog-close`) and a `matButton="filled" type="submit" form="{singular}-form"` "Salvar".

scss: `form { display: flex; flex-direction: column; width: 400px; }`.

Money is typed as text so it takes a decimal comma, like `transaction-form.ts`: `matTextPrefix` "R$", a `Validators.pattern` with up to two decimals, prefilled with `toFixed(2).replace('.', ',')`, parsed back with `replace(',', '.')`.

### wiring

- `app.routes.ts`: `{ path: '{plural}', loadChildren: () => import('./{plural}/{plural}.routes').then((m) => m.{plural}Routes) }` — always lazy, the initial bundle is near its budget.
- `app.ts`: add `{ route: '/{plural}', label: '...', icon: '...' }` at the end of `links`.
- `app.spec.ts`: it asserts the exact list of links, so add the new one there.

## Testing

Write a spec for every file above, modeled on the matching `categories/` or `transactions/` spec. Use the **write-front-tests** skill for them. It has the setup for each kind of spec, what each should cover, and the pitfalls that hang or break tests silently: resources in error, debounced filters, `whenStable()` with a pending request, and the stubbed `IntersectionObserver`.

## Verify

From `front/`, in the `web` container, with the project's Node (see `front/AGENTS.md`):
```bash
docker compose run --rm --no-deps web npx prettier --write src/app/{plural} src/app/app.routes.ts src/app/app.ts src/app/app.spec.ts
docker compose run --rm --no-deps web npx ng test --watch=false
docker compose run --rm --no-deps web npm run lint
docker compose run --rm --no-deps web npm run build
```
The build warns at 700 kB initial (it's ~660 kB). A lazy feature shouldn't move the initial total; if it does, something was imported eagerly — find it before touching the budget.

## Checklist

| File | Notes |
|---|---|
| `types/{singular}.ts` | `{Entity}` + `{Entity}Input = Pick<...>`; in `shared/{plural}/` once another feature uses it |
| `types/{singular}-filters.ts` | all optional, empty means not applied |
| `services/{plural}.service.ts` + spec | `list(filters, sort, page)` returns `Observable<PagedList<T>>` |
| `testing/{singular}-fixture.ts` | `build{Entity}(overrides)` |
| `components/{plural}-filters/*` | Signal Forms, debounce text, clear buttons |
| `components/{plural}-table/*` | `list`/`selection`/`sort` inputs, `select` column, `matSort`, sticky header, no-data row |
| `components/{singular}-form/*` | dialog, Reactive Forms, saves through `data.save` and closes once it succeeds |
| `pages/{plural}-page/*` | `infiniteList`, `listSelection`, `app-list-more`, `app-list-counter`, snackbars, undo |
| `{plural}.routes.ts` | lazy page |
| `app.routes.ts`, `app.ts`, `app.spec.ts` | lazy route + sidenav link (last) + its test |

## Common Mistakes

- Editing `back/` to make the front work — propose the API change and wait.
- Keeping list state by hand, or subscribing to `list()` in the page: `infiniteList` already loads the batches, starts over on a new query and reloads.
- A `mat-paginator`, a sort menu, or filters behind a show/hide button in a new list: the rows scroll, the column headers sort and the filters stay in view.
- Selection checkboxes with `(change)`, or without `clickAction: 'noop'`: the checkbox drifts from the selection.
- Reading another feature's `resource.value()` without `hasValue()` — it throws when the request fails, and the page breaks instead of showing the error.
- Building custom cards, lists, empty states or CSS where a Material component or `--mat-sys-*` token exists; adding responsive/mobile styles.
- Sending empty filters to the API (`name=`) — skip them in `list()`.
- Writing UI text in English or with the wrong gender; inventing an error message when the API's `detail` is available.
- Importing the feature eagerly (e.g. its types or service from `app.ts`), which grows the initial bundle.
