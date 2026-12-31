---
name: scaffold-feature
description: Use when adding a new feature/screen to the Denarius Angular front (e.g. Accounts, Budgets, Goals) that lists an API resource in a table with filters, sort and a create/edit dialog — the page + filters + table + form + service + types + routes + sidenav link set that `categories/` and `transactions/` follow, with the infinite scroll, row selection, column sort and counter of `shared/paging/`. Also use when adding one of those pieces to an existing feature (e.g. "add filters to the X page", "add a form dialog for Y"), or when the user asks in Portuguese for "nova tela", "nova página", "CRUD de X no front", "listagem de X".
---

# Scaffold Feature

## Overview

`categories/` is the reference the user fixed and asked to replicate. **Copy its files and rename: they are the pattern, and this skill does not repeat their code.** It holds what they don't show: the choices to make with the user, the reasons and the traps. Where this text and the code disagree, the code is right; fix the text.

Read before starting (in `src/app/`):
- `categories/` whole, and `shared/categories/` (the type, its fixture and the full list that other features use)
- `shared/name-color-form/` (the dialog of accounts and categories), `shared/dialog-saving/` (how every dialog waits for the API), `shared/unsaved-changes/` (how it asks before losing what was typed) and `shared/row-saving/` (how every page creates, edits and restores)
- `shared/paging/` (`infinite-list`, `list-selection`, `list-more`, `list-counter`), and `front/docs/design.md`, which says how lists, dialogs, messages and confirmations look and behave
- `transactions/`, when the feature shows data of another one (lookups by id, selects fed by another list)

The user wants the front **as simple as possible**: desktop layout only, fewer files and less indirection. A feature is built from the components that exist (rule F4 of `front/AGENTS.md`): the project's own one in `shared/` when its type was already replaced, the Angular Material one while it was not. If something looks like it needs a new component, say so in the proposal instead of writing it inside the feature. Colors come only from the tokens, never a hex value in a feature's SCSS. A look that should change for every table, card or button goes in the `mat.*-overrides` of `src/material.scss`, not in the feature; a color of the design changes only in `src/_tokens.scss`, and `src/theme.spec.ts` checks its contrast.

## Before Starting

1. **Get the API contract first — it can block everything else.** If the user gave the contract in the request (e.g. the backend lives on another branch), use it as is. Otherwise open `../back/src/Denarius.WebAPI/Controllers/{Feature}Controller.cs` and the operations of `../back/src/Denarius.Application/{Feature}/` (each one has its own folder with its `Input` and `Output`; `List/` also has the `*OrderField` enum): they give the fields, the list query params, the sort fields and the error behavior.
   - **Never edit `back/`** in a front task — the user reverted that once.
   - The list must be paginated, with `page`/`pageSize` and a `{ items, total }` answer (`back/docs/api.md`, "Paginação"): the infinite list needs both.
   - If the endpoint or a needed param doesn't exist and no contract was given, stop before writing any front code. Tell the user what's missing, say what the existing API already covers, and propose a contract (routes, fields, list params, sort fields) for them to build with the backend's own `scaffold-entity` / `add-use-case` skills, run from `back/`.
2. **Propose, then confirm** with the user, deriving defaults from the contract:
   - table columns (and which are money, counts, dates)
   - filters (one per list query param; a `dateRef` param becomes the shared month field), always in view
   - sortable columns (one per `*OrderField` value; a column the API can't sort gets no sort header) and the default sort — by name A–Z when there is a name; numbers and dates start from the largest
   - form fields and validation (max lengths come from the entity and its value objects, in `Denarius.Domain`)
   - what "Excluir" does (see "Deletion")
   - sidenav label (pt-BR) and Material icon; the new link goes last. An icon is `<mat-icon fontIcon="add" />`, never a text inside it, and a new one is added to `src/_icons.scss`

   When something doesn't fit the pattern (a computed column, a month that identifies the record rather than filters it, data only partly in the API), say so in the proposal instead of forcing it into the template.
3. All user-facing text is **pt-BR** (mind gender agreement: "Categoria criada." / "Transação salva." / "Orçamento criado."; "120 categorias · 3 selecionadas"); code, identifiers and comments are English.

## Files

Names below use `categories` / `category` / `Category` as placeholders — plural folder, singular entity.

```
src/app/{plural}/
├── {plural}.routes.ts                       export const {plural}Routes: Routes (loadComponent of the page)
├── types/{singular}.ts                      interface {Entity} (the API output) + type {Entity}Input = Pick<...>
├── types/{singular}-filters.ts              interface {Entity}Filters, every field optional
├── services/{plural}.service.ts             class {Plural}Service
├── testing/{singular}-fixture.ts            build{Entity}(overrides)
├── pages/{plural}-page/                     class {Plural}Page        app-{plural}-page
├── components/{plural}-filters/             class {Plural}Filters     app-{plural}-filters
├── components/{plural}-table/               class {Plural}Table       app-{plural}-table
└── components/{singular}-form/              class {Entity}Form        app-{singular}-form (not for just a name and a color: see "Form")
```

- Every file with behavior has its `.spec.ts` beside it. Classes have no `Component` suffix; use `templateUrl`/`styleUrl`, not inline.
- Once another feature uses the entity, its type, fixture and full list (`{singular}-list.service.ts`, which goes through the pages with `fetchAllPages`) move to `shared/{plural}/`, as `shared/categories/` and `shared/accounts/` did.
- **Wiring:** a lazy route in `app.routes.ts` (`loadChildren`), before the final `**`; the `title` of the page in `{plural}.routes.ts`, the same text as its header (the tab shows it), and its case in `app.routes.spec.ts`; the link at the end of `links` in `core/components/sidenav/sidenav.ts`, and the new link in `app.spec.ts`, which asserts the exact list. Import nothing of the feature eagerly: the initial bundle is near its budget.

## What the files don't tell

**Service.** `sort.active` is the API's own `orderBy` value, so a column is named after it. An empty filter is left out of the params: `name=` is a filter for the API.

**Page.**
- `filters` and `sort` use `shallowEqual`, so only a real change reloads the list and clears the selection.
- `keepInAddress` (`shared/address/`), first in the constructor, keeps the filters, the month and the sort in the address and reads them back: `read` sets the signals from the parameters, `write` says them with `null` for a default. Names and values are the API's own, but the month is `month=YYYY-MM`. The text of a search stays out. The page starts its signals with the defaults, and doesn't read `ActivatedRoute` itself.
- `infiniteList` already loads the batches, starts over on a new query and reloads what was loaded without moving the scroll. Don't keep list state by hand or subscribe to `list()`.
- A response may arrive after its page was left ("Desfazer" lives in the snackbar). The `reload()` of `infiniteList` then asks for nothing and tells the open page through `LateChanges`, so don't guard it with `destroyRef.destroyed`. A page that shows balances, counts or transactions calls `reloadOnLateChange` in its constructor with what "Recarregar" does; an `rxResource` goes through `reloadWhenIdle`, because a read under way may bring the data of before the change. A change that reloads no list, like the import, calls `notify()` itself, and only when its page was already left (`destroyRef.destroyed`).
- `mat-paginator` (`list-paginator`, `url-paging`) is only for the import layouts and the import preview. A new list has no paginator, no sort menu and no show/hide button for the filters.
- Creating, editing and restoring go through `rowSaving` (`shared/row-saving/`), which shows the outcome and reloads. Errors show the `detail` of the API, already in pt-BR; the message written in the page is only the fallback. `restore` takes its own messages, with the name of the item through `quotedName` (`shared/quoted-name/`), and offers "Tentar de novo" when there is no answer or the API fails. When the form offers other items (accounts, categories), pass `missing` with what "Recarregar" does: it runs when a save gets a 404.
- The list of another feature (as transactions needs categories and accounts) is an `rxResource` over its shared full-list service: it loads on open and on "Recarregar", not with every batch. **`value()` throws while a resource is in error**, so guard it with `hasValue()` everywhere, and give the filters and the form a `computed` plain array.

**Filters.** Signal Forms over the `model`. Text waits for a pause (`debounce`), because every change reloads the list. Copy `accounts-filters`, with a single `clear(event, filter)`; `categories-filters` still has one method per filter. The `stopPropagation` in it keeps a select from opening. `app-month-field` takes `clearable`, unless the data always refers to a month, as the balances do.

**Table.**
- The checkboxes only show what the selection says (`clickAction: 'noop'`, `[checked]` and `(click)`). With `(change)`, they drift from it.
- `content-visibility` on the row checkboxes keeps the header click under 100 ms with 1,000 rows (SC-008 of `005-paginacao`): keep it.
- Rows in `matCellDef` are untyped, so indexing a `Record` with them fails strict template checking (TS7053): look labels up in a small method.
- A value, a percentage, a quantity or a date that is the whole text of a cell has the global class `.figure`, also in an `input`. Money that moved has `.positive` above zero and nothing below; only a balance has `.negative` below zero (`accounts-table` has both). An entity with a color is a chip (`appMatChipColor`); other values are plain text.
- **A calendar day** (the `date` of a transaction) is shown as `x.date.slice(0, 10) | date: 'shortDate'`: the pipe reads the bare day as local, so it is right in any time zone, while `'UTC'` shows the day before east of Greenwich. Forms convert it with `DateUtils.fromApiDate` and `toApiDate`.

**Form.** An item with only a name and a color uses `NameColorForm`: add its noun to `NameColorFormData`. The title is in the feminine ("Nova"), so a masculine noun needs a change there first. For any other item, copy `transaction-form`. Dialogs use **Reactive Forms**, not Signal Forms: keep it like the existing ones. The dialog sends the `save` of its data through `dialogSaving` (`shared/dialog-saving/`), which locks the form and the dialog until the API answers, closes it on success, and on a refusal leaves it open with what was typed and the focus where it was. It also has `unsaved = unsavedChanges(() => …)` (`shared/unsaved-changes/`), with everything the person can change, also what is not in the form; the page opens it with `{ ...FORM_DIALOG, data }`, and the route takes `...LEAVE_FORM` (`leave-form.guard.ts`). Without the three, Esc, a click outside or "Voltar" lose what was typed, or leave the dialog over the next page. The lists a dialog offers come in its data as signals, made with `lastLoaded` (`shared/dialog-choices/`), and the form calls `dropMissingChoice` for each choice, so that one that no longer exists leaves the field empty. An optional field shows no error, so it says what left in a `mat-hint`, with the item `dropMissingChoice` returns (`layout-dialog`). What is not in the form, like the swatches, takes `[disabled]="saving()"`. "Salvar" takes `[busy]="saving()"`, and "Cancelar", `[disabled]="saving()"` (see **Buttons**). `Validators.required` accepts spaces, which the API refuses: a required text also needs `Validators.pattern(/\S/)`. Money is typed as text, for the decimal comma: copy `transaction-form.ts`.

A field with a fixed set of values (a type, a status) gets its pt-BR labels in a `Record` next to its type, used by the table, the filters and the form.

### Buttons

Every button is an `appButton` (`shared/button/`) of one of the four kinds in `docs/design.md`, "Botões"; never a Material one. The icon goes in `icon`, not in a `<mat-icon>` inside it. `busy` is for the action the button itself started, and `disabled` for the rest: both stop the click and keep the focus, so a handler needs no guard. Import `Button` in the component: without it the attribute does nothing, and `theme.spec.ts` fails.

### Deletion

"Excluir" is never blocked because of what the row holds. Choose with the user:

| The row… | Copy |
|---|---|
| has transactions of its own, as an account or a category does | `rowDeletion` (`shared/delete-with-transactions/`): at once when the API says `canDelete`, or through a dialog that asks what to do with the transactions. Its texts are about transactions and in the feminine ("excluída"): for another dependent or gender, propose first |
| has nothing that depends on it | `delete` of `layouts-page.ts`: at once, with **Desfazer**, which creates the item again (the API has no undelete) |
| is one of many selected | `delete-selected-button` and `delete-selected-dialog` of `transactions/`, only if the API deletes in batch. There is no undo, so it asks first |

In a dialog, the button that confirms is `danger` and takes `[busy]` while it waits, as "Salvar" does.

In the first two, the ids in `deleting` guard a second click and disable the actions of the row until it leaves the list.

## Testing

Write a spec for every file with behavior, modeled on the matching `categories/` or `transactions/` spec, with the **write-front-tests** skill: it has the setup of each kind, what to cover and the pitfalls that hang or break tests silently.

## Verify

From `front/`, in the `web` container, with the project's Node (see `front/AGENTS.md`):
```bash
docker compose run --rm --no-deps web npx prettier --write src/app/{plural} src/app/app.routes.ts src/app/app.spec.ts src/app/core/components/sidenav
docker compose run --rm --no-deps web npx ng test --watch=false
docker compose run --rm --no-deps web npm run lint
docker compose run --rm --no-deps web npm run build
```
The build warns at 700 kB initial. A lazy feature shouldn't move the initial total; if it does, something was imported eagerly — find it before touching the budget.
