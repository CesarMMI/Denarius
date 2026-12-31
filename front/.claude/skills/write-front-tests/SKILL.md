---
name: write-front-tests
description: Use when writing, fixing or extending unit tests (`*.spec.ts`) in the Denarius Angular front — services, pages, tables, filters, dialog forms, shared components/directives, utils, the infinite lists and their selection — or when a front test hangs, flakes or fails in a confusing way (`ResourceValueError`, `whenStable()` never resolving, a select or filter change not reaching the model, the next batch never asked). Also use when the user asks in Portuguese for "testes do front", "cobrir X com testes", "escrever o spec de Y", "teste travando".
---

# Write Front Tests

## Overview

Angular 22, standalone, **zoneless**, `OnPush` (the default of 22, so no component says it), Vitest through `@angular/build:unit-test` with jsdom. `describe`/`it`/`expect`/`vi` are globals (no import). There is no `fakeAsync` (it needs zone.js): time passes for real, and the app settles with `await fixture.whenStable()` / `TestBed.tick()`.

Every spec sits next to its file and has a model in the codebase — find the closest one and copy its setup and helpers; they are the house style:

| What you test | Setup | Model spec |
|---|---|---|
| Pure function / static class | plain `describe`, `it.each` for tables of cases | `shared/date/utils/date-utils.spec.ts` |
| Service with `HttpClient` | `HttpTestingController`, `verify()` after each | `categories/services/categories.service.spec.ts` |
| Function that works on a resource (`httpResource`) | the resource made in `TestBed.runInInjectionContext`; before each `expectOne`, a task (`setTimeout`) and a `TestBed.tick()` | `shared/reload-when-idle/reload-when-idle.spec.ts` |
| Table of a list page | the page's list as plain signals (`items`, `total`, `firstLoading`, `error`) and a `listSelection` made in `TestBed.runInInjectionContext`, no HTTP; another feature's list as `resourceFromSnapshots(signal(...))` | `categories/components/categories-table/categories-table.spec.ts`, `transactions/components/transactions-table/transactions-table.spec.ts` |
| Infinite list, selection | a `Host` whose `fetch` returns `Subject`s the test answers; `listSelection` in `TestBed.runInInjectionContext` | `shared/paging/infinite-list.spec.ts`, `shared/paging/list-selection.spec.ts` |
| Component with `model`/inputs, directive | a `Host` component binding it | `shared/paging/list-more`, `shared/date/components/month-field`, `shared/mat-chip-color` specs |
| Filters (Signal Forms + Material fields) | `Host` with `[(filters)]` + component harnesses | `transactions/components/transactions-filters/transactions-filters.spec.ts` |
| Dialog form | fake `MatDialogRef` + `MAT_DIALOG_DATA` with a `save` spy, and the lists it offers as signals, in a `render()` helper | `transactions/components/transaction-form/transaction-form.spec.ts` |
| Page | real `HttpTestingController`, fake `MatDialog` and `MatSnackBar`, `FakeIntersectionObserver` stubbed | `categories/pages/categories-page/categories-page.spec.ts`, `transactions/pages/transactions-page/transactions-page.spec.ts` |
| What a page keeps in the address | `router.navigateByUrl(address)` before the page is created; after a change, a tick, a short timeout and `router.url` | the `the address` group of `accounts/pages/accounts-page/accounts-page.spec.ts`; the history itself, in `shared/address/keep-in-address.spec.ts` |
| App shell / router | `provideRouter` with blank components | `app.spec.ts` |
| Real routes (redirects, lazy pages, tab titles) | `provideNavigation(routes)`, the router as the app sets it up, + a side-effect import of each page the navigation loads | `app.routes.spec.ts` |
| The browser's "Voltar" and "Avançar" | `provideNavigation([...])` + `router.initialNavigation()`, or the router does not hear them; `Location.back()`/`forward()`, then a short timeout | `navigation.providers.spec.ts`, `leave-import.guard.spec.ts`, `leave-form.guard.spec.ts` |

In a model, the setup and the helpers come before its first test. The page specs are long: read that part, about 200 lines, and only the tests closest to yours.

## How the tests read

- **Test behavior through the DOM**, the way the user sees it: visible text, `aria-label`s, the requests sent, what the dialog closes with, what the snackbar says. Reach into a component instance only for what the DOM can't drive (a `MonthField` value, a filters `model` in a page spec).
- **Names say the behavior**, in English: `should list the categories in the API order`, `should say when the categories fail to load`, `should only offer "%s" while the filter is set, and empty it`. Group with `describe('loading' | 'filters' | 'saving' | 'deleting' | 'creating' | 'editing')`.
- **UI strings are asserted exactly** in pt-BR (`'Nenhuma categoria encontrada.'`, `'Categoria criada.'`), so a typo or wrong gender fails.
- **Data comes from fixtures**: `buildCategory({ id: 'mercado', name: 'Mercado', ... })` from the feature's `testing/` folder, with readable ids. Create the fixture file when a feature lacks one.
- **Small helpers inside the `describe`**: `column(name)`, `noDataRow()`, `rowButton(row, 'Editar' | 'Excluir')`, `headerButton(label)`, `listRequests()`, `expectList()`, `asked(req)`, `page(items, total)`, `flushList(items)`, `sortBy(label)`, `headerCheckbox()`, `rowCheckbox(name)`, `counter()`, `settle()`, `dialogReturns(result)`, `render(data)`. Reuse the names the existing specs use.
- Specs that render money or dates call `registerLocaleData(localePt)` at the top and provide `provideLocale()` (`core/providers/locale.providers.ts`).
- Keep a test to one behavior and assert its outcome; don't snapshot whole templates or assert Material internals.

## Settling the app (zoneless)

- After changing an input, a signal or clicking: `await fixture.whenStable()`.
- The list's requests (an `infiniteList` or an `httpResource`) and effects only run after `TestBed.tick()`. Put it inside a `listRequests()` helper so every check is preceded by a tick, with `expectList()` (exactly one) and `expectNoListRequest()` (none) on top of it. A new query or a reload cancels the request before it, so `listRequests()` keeps only the ones still wanted: `httpTesting.match(...).filter((req) => !req.cancelled)`.
- **`whenStable()` waits for pending HTTP requests.** To see a loading state, flush nothing and call `fixture.detectChanges()` instead; flush the request at the end so `verify()` passes.
- **The next batch is asked when the end of the rows comes into view**, and jsdom has no `IntersectionObserver`. Stub it in `beforeEach` (`vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver); FakeIntersectionObserver.reset();`) and undo it in `afterEach` (`vi.unstubAllGlobals()`). Then `FakeIntersectionObserver.setVisible(true)`, `await settle()` (a `setTimeout`: the observer notifies after the current task) and `expectList()`. Put it back to `false` before flushing, or the next batch is asked at once.
- Timers are real: for a 300 ms debounce, `await new Promise((r) => setTimeout(r, 300))`.
- Things rendered in an overlay (menu items, select panels, dialogs) are outside the fixture — query `document`, or use a harness.

## What the DOM doesn't show

- **Color of a chip, tooltip of a button**: read them from the directive, with `injector.get(MatChipColor).color()` and `injector.get(MatTooltip).message` (`accounts-table.spec.ts`). A button of the app is never `disabled`: ask `isDisabled(button)` (`shared/button/testing/is-disabled.ts`), which reads its `aria-disabled`.
- **A Material child** that would open an overlay: spy on its instance, as `month-field.spec.ts` does with the `MatDatepicker`.
- **Numbers in the labels, in the locale of the app**: reset the `TestBed` and provide `provideLocale()` (the end of `list-selection.spec.ts`).
- **What closes a dialog** (Esc, a click outside, a question over it): with the real `MatDialog`, `MATERIAL_ANIMATIONS` disabled and the dialogs read from `document` (`unsaved-changes.spec.ts`). jsdom doesn't compute where the focus starts in a dialog: check it in the browser.
- **"Cancelar"** closes the dialog with an empty string, not with `undefined`: assert that the result is falsy.

## Pitfalls

Each of these cost an investigation; the last one hangs the test without an error.

- **`Resource.value()` throws `ResourceValueError` while the resource is in error.** Components read it only after `hasValue()`; always cover the error state so a missing guard fails a test.
- **Tables don't load anything: don't use HTTP or an `infiniteList` for them.** Give them the page's list as plain signals and switch with `list.firstLoading.set(true)`, `list.error.set(true)`, `list.items.set([...])`. Another feature's list is a `Resource`: `resourceFromSnapshots(signal<ResourceSnapshot<T[] | undefined>>({ status: 'resolved', value: [...] }))`, switched with `.set({ status: 'loading' | 'error' | 'resolved', ... })`.
- **The selection checkboxes use `clickAction: 'noop'`**: they show what the selection says. Click the `input` (`th input[type="checkbox"]`, `` `tr[mat-row] input[aria-label="Selecionar ${name}"]` ``), then `await fixture.whenStable()` before asserting `checked`/`indeterminate` and the counter.
- **`mat-select` bound with `[formField]` goes through its ControlValueAccessor**: `triggerEventHandler('valueChange')` does not change the form. Use `MatSelectHarness.clickOptions({ text })`. For `MonthField`, `By.directive(MonthField)` then `componentInstance.value.set(new Date(...))`.
- **Debounced text filters** (`debounce(path.x!, 300)`) update the model only after the pause, or at once on blur (`markAsTouched` flushes). Test both: `MatInputHarness.setValue` + 300 ms; `setValue` + `.blur()`.
- **`expectOne`/`expectNone` with a string compare it with the URL *with* its query string.** For a request with params (the lists always send `orderBy`/`asc`, the reports `month`), use a predicate on `req.url`, or `expectNone` never fails. And call `expectNone` before awaiting stability: after `await fixture.whenStable()`, a pending reload hangs the test and the assertion never runs.
- **An icon has no text**: read it from the `data-mat-icon-name` of its `mat-icon`. That it is drawn, and the colors, fonts and contrast, are in CSS, which jsdom doesn't apply: `src/theme.spec.ts` reads the style files as text. A class that is there may still lose to a style of Material, so look at the page too.
- **Navigating the real routes loads the lazy pages inside the test.** With the app's `routes`, `navigateByUrl` runs each `loadChildren`/`loadComponent`, and the first load of a page brings Material and forms (Chart.js for `/reports`) into the worker within the test's 5 s timeout: the test passes alone and times out now and then under the full suite. Import each page the navigation reaches for its side effect (`import './transactions/pages/transactions-page/transactions-page';`), with a comment saying why, so the cost moves to the import phase. Don't raise the timeout.
- **In page specs, never drive an action through a harness when it triggers a list request**: the harness's `whenStable()` waits on the request and hangs forever. Change filters through the filters component's `model` (`filters()!.filters.set({...})`) and sort by clicking the column's `th.mat-sort-header` (`sortBy('Saldo')`), then `expectList()`.

## What to cover

- **Service**: `list()` params — default, empty filters skipped, sort as `orderBy`/`asc`, `page`/`pageSize`, all filters together (exact `params.toString()`); the page the API sent passes through; each mutation's method, URL, body and response.
- **Table**:
  - rows in the order loaded; formatted money/dates (pt-BR), in `.figure`; `.positive` only on money that came in and `.negative` only on a balance below zero, with neither on zero;
  - spinner while `firstLoading`, error text, empty text;
  - `edit`/`delete` emit the right row; disabled actions and their tooltip (`injector.get(MatTooltip).message`), and the actions of a row being deleted;
  - the `select` column: the name of each row's checkbox, and the header's label, `checked`, `indeterminate` and `disabled` for each state;
  - sorting: which columns have a sort header, the arrow and `aria-sort` of the active one, the direction a click starts with, and the `sort` model updated.
- **Filters**: each field updates the model; text after the pause and on blur; each clear button appears only while set and empties only its filter (`it.each`); clearing a select doesn't open it.
- **Form**: title for new/edit; prefilled values; invalid input doesn't `close` and shows the `mat-error`; valid submit calls `save` with exactly the API input (conversions like sign, decimal comma, a date as `YYYY-MM-DD`, trimmed text) and closes only once it succeeds; while saving, the actions are blocked; a refusal keeps the form open with what was typed; cancel closes without a result.
- **Page**:
  - the first request (`page=1&pageSize=50` with the default sort); spinner, rows, error + **Recarregar**;
  - the next batch once the end is in view, none after the last, and "Tentar de novo" after a failure;
  - filters always in view, and a filter or a column header reloading from the first batch with exact params;
  - a reload or a save asking for what is loaded, in pages of 100, keeping the rows;
  - the counter;
  - the selection: rows, the header's three clicks, cleared by a filter or the sort, kept by a reload;
  - create/update/cancel; API `detail` vs. fallback message on errors, without reloading (a 404 of a form that offers other items reloads); delete + **Desfazer** recreating, and "Tentar de novo" sending the same data when there is no answer;
  - query params the page reads, with `page`/`pageSize` leaving the URL.

## Run

From `front/`, in the `web` container, with the project's Node (see `front/AGENTS.md`: the host has no usable `node_modules`):
```bash
docker compose run --rm --no-deps web npx ng test --watch=false --include='src/app/categories/**/*.spec.ts'   # while iterating
docker compose run --rm --no-deps web npx ng test --watch=false                                                # before finishing
docker compose run --rm --no-deps web npm run lint
docker compose run --rm --no-deps web npx prettier --write <changed specs>
```
`afterEach(() => httpTesting.verify())` fails a test that left a request unanswered — flush it rather than dropping the `verify()`.

## Common Mistakes

- `await TestBed.inject(ApplicationRef).whenStable()` with a navigation waiting for a guard's question → the same hang: a pending navigation keeps the app unstable. Wait with a short timeout and `TestBed.tick()`.
- `await fixture.whenStable()` with a list request pending → the test hangs until Vitest's timeout. Use `detectChanges()` for loading states and `expectList()` (which ticks) before awaiting.
- A page or `app-list-more` spec without the `FakeIntersectionObserver` stub → `IntersectionObserver is not defined`; forgetting `setVisible(false)` before flushing a batch → the next one is asked at once and `verify()` fails.
- Using a harness in a page spec for an action that reloads the list → same hang.
- Forgetting `TestBed.tick()` before `expectOne` → "Expected one matching request, found none".
- Triggering `valueChange` on a `mat-select` and wondering why the model didn't change.
- Asserting on `component.something()` protected state instead of the DOM; mocking the service in page specs (the page specs go through `HttpTestingController` so the real params are checked).
- Changing the app code just to make it testable — if a test seems to need that, look again at how the model spec handles it first.
