# Spec recipes

Skeletons distilled from the existing specs. `{Entity}`/`{plural}` are placeholders (`Category`/`categories`). Open the model spec named in each section for the full version.

## Contents
- [Service with HttpClient](#service-with-httpclient)
- [Service with an httpResource](#service-with-an-httpresource)
- [Table of a list page](#table-of-a-list-page)
- [Infinite list and selection](#infinite-list-and-selection)
- [Component or directive through a Host](#component-or-directive-through-a-host)
- [Filters](#filters)
- [Dialog form](#dialog-form)
- [Page](#page)
- [App shell / router](#app-shell--router)

## Service with HttpClient

Model: `categories/services/categories.service.spec.ts`.

```ts
describe('{Plural}Service', () => {
	const baseUrl = '{plural}';
	let service: {Plural}Service;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		service = TestBed.inject({Plural}Service);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	describe('list', () => {
		/** Asks for a page of the list and returns the request the service sent. */
		function ask(...args: Parameters<{Plural}Service['list']>) {
			service.list(...args).subscribe();
			return httpTesting.expectOne((req) => req.method === 'GET' && req.url === baseUrl);
		}

		it('should GET the {plural} endpoint without params by default', () => {
			const req = ask();
			expect(req.request.params.keys()).toEqual([]);
			req.flush({ items: [], total: 0 });
		});
		// the page the API sent passes through; empty filters skipped; sort → 'orderBy=x&asc=false';
		// page → 'page=2&pageSize=50'; every filter together → exact params.toString()
	});

	it('create should POST the input', () => {
		let response: unknown;
		service.create(input).subscribe((value) => (response = value));
		const req = httpTesting.expectOne(baseUrl);
		expect(req.request.method).toBe('POST');
		expect(req.request.body).toEqual(input);
		req.flush(entity, { status: 201, statusText: 'Created' });
		expect(response).toEqual(entity);
	});
	// update → PUT `${baseUrl}/${id}`; delete → DELETE, flush(null, { status: 204, ... }), assert `complete`
});
```

## Service with an httpResource

Model: `shared/colors/colors.service.spec.ts`. The resource issues its request on `TestBed.tick()`; after flushing, settle with `TestBed.inject(ApplicationRef).whenStable()`.

```ts
beforeEach(() => {
	TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
	service = TestBed.inject(ColorsService);
	httpTesting = TestBed.inject(HttpTestingController);
	TestBed.tick();
});

async function respond(body: string[] | 'error') {
	const req = httpTesting.expectOne(URL);
	if (body === 'error') req.flush('', { status: 404, statusText: 'Not Found' });
	else req.flush(body);
	await TestBed.inject(ApplicationRef).whenStable();
}
// reload: service.reload(); TestBed.tick(); await respond(...)
```

## Table of a list page

Model: `categories/components/categories-table/categories-table.spec.ts` (with another feature's list as a `Resource`: `transactions-table.spec.ts`).

The table reads the page's infinite list; here it is plain signals, and the selection is a real one.

```ts
registerLocaleData(localePt);

describe('{Plural}Table', () => {
	let fixture: ComponentFixture<{Plural}Table>;
	let element: HTMLElement;
	let selection: ListSelection;
	/** What the table reads of the list of the page; the list is a longer one, of which these are the loaded rows. */
	let list: {
		items: WritableSignal<{Entity}[]>;
		total: WritableSignal<number>;
		firstLoading: WritableSignal<boolean>;
		error: WritableSignal<boolean>;
	};

	beforeEach(async () => {
		TestBed.configureTestingModule({ providers: [provideLocale(), provideRouter([])] });
		selection = TestBed.runInInjectionContext(() => listSelection(() => 0));
		list = { items: signal([a, b, c]), total: signal(23), firstLoading: signal(false), error: signal(false) };
		fixture = TestBed.createComponent({Plural}Table);
		element = fixture.nativeElement;
		fixture.componentRef.setInput('list', list);
		fixture.componentRef.setInput('selection', selection);
		fixture.componentRef.setInput('sort', { active: 'name', direction: 'asc' });
		await fixture.whenStable();
	});

	function column(name: string) {
		return Array.from(element.querySelectorAll(`tr[mat-row] .mat-column-${name}`)).map((cell) => cell.textContent?.trim());
	}
	function noDataRow() {
		return element.querySelector('td[colspan]')?.textContent?.trim();
	}
	function rowButton(row: number, label: 'Editar' | 'Excluir') {
		return element.querySelectorAll<HTMLButtonElement>(`tr[mat-row] button[aria-label="${label}"]`)[row];
	}
	function headerCheckbox() {
		return element.querySelector<HTMLInputElement>('th input[type="checkbox"]')!;
	}

	it('should show a spinner while the first batch loads', async () => {
		list.items.set([]);
		list.firstLoading.set(true);
		await fixture.whenStable();
		expect(element.querySelector('td[colspan] mat-progress-spinner')).not.toBeNull();
	});

	it('should say when the {plural} fail to load', async () => {
		list.items.set([]);
		list.error.set(true);
		await fixture.whenStable();
		expect(noDataRow()).toBe('Não foi possível carregar as ...');
	});

	it('should emit the row to edit or delete', () => {
		const edit = vi.fn();
		fixture.componentInstance.edit.subscribe(edit);
		rowButton(2, 'Editar').click();
		expect(edit).toHaveBeenCalledWith(c);
	});

	it('should select the loaded rows from the header', async () => {
		headerCheckbox().click();
		await fixture.whenStable();
		expect(selection.count(23)).toBe(3);
		expect(headerCheckbox().indeterminate).toBe(true);
		expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar todas as 23');
	});

	it('should sort by the column clicked', async () => {
		Array.from(element.querySelectorAll<HTMLElement>('th.mat-sort-header'))
			.find((th) => th.textContent?.trim() === 'Saldo')!
			.click();
		await fixture.whenStable();
		expect(fixture.componentInstance.sort()).toEqual({ active: 'balance', direction: 'desc' });
	});
});
```

Chip colors: `fixture.debugElement.queryAll(By.directive(MatChipColor)).map((chip) => chip.injector.get(MatChipColor).color())`. Tooltips: `debugElement.queryAll(By.directive(MatTooltip)).find((el) => el.nativeElement === button)!.injector.get(MatTooltip).message`. Disabled-but-interactive buttons: `getAttribute('aria-disabled')`.

## Component or directive through a Host

Models: `shared/paging/list-more/list-more.spec.ts`, `shared/date/components/month-field/month-field.spec.ts`, `shared/mat-chip-color/mat-chip-color.spec.ts`, `shared/page-header/page-header.spec.ts`.

A `Host` binds the component as a parent would, so two-way `model`s, attribute inputs and content projection are tested for real; assert on the host's signals.

```ts
@Component({
	imports: [ListMore],
	template: `<div #scroller class="rows">
		<app-list-more [list]="list" [scroller]="scroller" itemsName="transações" />
	</div>`,
})
class Host {
	readonly list = new FakeList(); // the signals and methods `ListMore` reads, with `vi.fn()` for `loadMore`/`retryMore`
}
```

Things in an overlay (menu items, select panels) are outside the host: query `document`.

Spy on a Material child through its instance: `vi.spyOn(fixture.debugElement.query(By.directive(MatDatepicker)).componentInstance, 'open').mockImplementation(() => undefined)`.

## Infinite list and selection

Models: `shared/paging/infinite-list.spec.ts`, `shared/paging/list-selection.spec.ts`.

`infiniteList` runs in a component (it reads the router and an injection context): a `Host` owns it, and its `fetch` returns a `Subject` per call, which the test answers.

```ts
@Component({ template: '' })
class Host {
	readonly filter = signal('a');
	readonly calls: { query: string; request: PageRequest; answer: Subject<PagedList<Thing>> }[] = [];
	readonly list = infiniteList<Thing, string>({
		query: () => this.filter(),
		fetch: (query, request) => {
			const answer = new Subject<PagedList<Thing>>();
			this.calls.push({ query, request, answer });
			return answer;
		},
	});
}
// open: navigate, createComponent(Host), TestBed.tick(); answer: calls[i].answer.next({ items, total }) (+ complete())
```

`listSelection` only needs an injection context: `TestBed.runInInjectionContext(() => listSelection(() => filter()))`. To test labels in the app's locale, `TestBed.resetTestingModule()` first, then `configureTestingModule({ providers: [provideLocale()] })` and create it again.

## Filters

Model: `transactions/components/transactions-filters/transactions-filters.spec.ts`.

```ts
@Component({
	imports: [{Plural}Filters],
	template: `<app-{plural}-filters [(filters)]="filters" />`,
})
class Host {
	readonly filters = signal<{Entity}Filters>({ name: '', type: '', month: null });
}

beforeEach(async () => {
	fixture = TestBed.createComponent(Host);
	host = fixture.componentInstance;
	loader = TestbedHarnessEnvironment.loader(fixture);
	await fixture.whenStable();
});

function field(label: string) {
	return loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
}
async function select(label: string) {
	return (await (await field(label)).getControl(MatSelectHarness))!;
}
async function input(label: string) {
	return (await (await field(label)).getControl(MatInputHarness))!;
}
function clearButton(label: string) {
	return loader.getHarnessOrNull(MatButtonHarness.with({ selector: `[aria-label="${label}"]` }));
}

it('should filter by the name after a pause in the typing', async () => {
	await (await input('Nome')).setValue('mer');
	expect(host.filters().name).toBe('');
	await new Promise((resolve) => setTimeout(resolve, 300));
	expect(host.filters().name).toBe('mer');
});

it.each([
	['Limpar nome', 'name'],
	['Limpar tipo', 'type'],
] as const)('should only offer "%s" while the filter is set, and empty it', async (label, filter) => {
	expect(await clearButton(label)).toBeNull();
	const filters: {Entity}Filters = { name: 'mer', type: 'x', month: null };
	host.filters.set(filters);
	await fixture.whenStable();
	await (await clearButton(label))!.click();
	expect(host.filters()).toEqual({ ...filters, [filter]: '' });
	expect(await clearButton(label)).toBeNull();
});
```

Month: `fixture.debugElement.query(By.directive(MonthField)).componentInstance.value.set(new Date(2026, 8, 1)); await fixture.whenStable();`.

## Dialog form

Models: `categories/components/category-form/category-form.spec.ts`, `transactions/components/transaction-form/transaction-form.spec.ts`.

```ts
let close: ReturnType<typeof vi.fn>;
let saveRequest: ReturnType<typeof vi.fn>;
let dialogRef: { close: typeof close; disableClose: boolean };

/** The form saves through `save` of its data and closes only once it succeeds. */
async function render(entity: {Entity} | undefined) {
	close = vi.fn();
	saveRequest = vi.fn(() => of({}));
	dialogRef = { close, disableClose: false };
	TestBed.configureTestingModule({
		providers: [
			{ provide: MatDialogRef, useValue: dialogRef },
			{ provide: MAT_DIALOG_DATA, useValue: { {singular}: entity, save: saveRequest } },
		],
	});
	fixture = TestBed.createComponent({Entity}Form);
	element = fixture.nativeElement;
	await fixture.whenStable();
}

function input(name: string) {
	return element.querySelector<HTMLInputElement>(`input[formControlName="${name}"]`)!;
}
async function type(name: string, value: string) {
	input(name).value = value;
	input(name).dispatchEvent(new Event('input'));
	await fixture.whenStable();
}
async function save() {
	element.querySelector('form')!.dispatchEvent(new Event('submit'));
	await fixture.whenStable();
}

describe('creating', () => {
	beforeEach(() => render(undefined));
	it('should not save without a name', async () => {
		await save();
		expect(saveRequest).not.toHaveBeenCalled();
		expect(close).not.toHaveBeenCalled();
		expect(element.querySelector('mat-error')?.textContent).toBe('Informe um nome');
	});
});
// editing: render(entity) in the test or a beforeEach; title 'Editar ...'; prefilled; save called with the exact input
// saving: make saveRequest return a Subject; close only after it answers; actions blocked and dialogRef.disableClose
// while waiting; on an error the form stays open with what was typed
// cancel: click button[mat-dialog-close]; expect(close).toHaveBeenCalledOnce(); expect(close.mock.calls[0][0]).toBeFalsy()
```

A form that loads something itself (like the category colors from `data/default-colors.json`) also gets `provideHttpClient(), provideHttpClientTesting()` and, after creating the component, `TestBed.tick()` + `expectOne(...).flush(...)`.

## Page

Models: `categories/pages/categories-page/categories-page.spec.ts`, `transactions/pages/transactions-page/transactions-page.spec.ts` (second resource, query params through a fake `ActivatedRoute`).

```ts
registerLocaleData(localePt);

let dialog: { open: ReturnType<typeof vi.fn> };
// The form saves through the `save` of its data: the fake dialog calls it, as the form would.
let snackBar: { open: ReturnType<typeof vi.fn> };
let snackBarAction: Subject<void>;

beforeEach(() => {
	vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
	FakeIntersectionObserver.reset();
	dialog = { open: vi.fn() };
	snackBarAction = new Subject<void>();
	snackBar = { open: vi.fn().mockReturnValue({ onAction: () => snackBarAction }) };
	TestBed.configureTestingModule({
		providers: [
			provideLocale(),
			provideRouter([]),
			provideHttpClient(),
			provideHttpClientTesting(),
			{ provide: MatDialog, useValue: dialog },
			{ provide: MatSnackBar, useValue: snackBar },
		],
	});
	httpTesting = TestBed.inject(HttpTestingController);
	fixture = TestBed.createComponent({Plural}Page);
	element = fixture.nativeElement;
});

afterEach(() => {
	httpTesting.verify();
	vi.unstubAllGlobals();
	FakeIntersectionObserver.reset();
});

/** The requests for the list that are still wanted: a reload or a new query cancels the one before it. */
function listRequests(): TestRequest[] {
	TestBed.tick();
	return httpTesting.match((req) => req.method === 'GET' && req.url === baseUrl).filter((req) => !req.cancelled);
}
function expectList(): TestRequest {
	const requests = listRequests();
	expect(requests).toHaveLength(1);
	return requests[0];
}
function expectNoListRequest() {
	expect(listRequests()).toHaveLength(0);
}
/** What a request asked for. */
function asked(req: TestRequest) {
	return req.request.params.toString();
}
/** A page of the list; the total counts every page. */
function page(items: {Entity}[], total = items.length): PagedList<{Entity}> {
	return { items, total };
}
async function flushList(items: {Entity}[]) {
	expectList().flush(page(items));
	await fixture.whenStable();
}
/** Lets the observer notify (it does after the current task). */
function settle() {
	return new Promise((resolve) => setTimeout(resolve));
}
/** Clicks the header of a column; sorting changes the query, so nothing waits for the new rows here. */
function sortBy(label: string) {
	Array.from(element.querySelectorAll<HTMLElement>('th.mat-sort-header')).find((th) => th.textContent?.trim() === label)!.click();
}
/** What the counter says under the table. */
function counter() {
	return element.querySelector('app-list-counter')?.textContent?.trim();
}
function headerButton(label: string) {
	return element.querySelector<HTMLButtonElement>(`app-page-header button[aria-label="${label}"]`);
}
function filters(): {Plural}Filters | undefined {
	return fixture.debugElement.query(By.directive({Plural}Filters))?.componentInstance;
}
function dialogReturns(input: unknown) {
	dialog.open.mockImplementation((_form: unknown, config: { data: { save: (input: unknown) => Observable<unknown> } }) => {
		// A refusal leaves the form open, and the page shows the error.
		if (input) config.data.save(input).subscribe({ error: () => undefined });
		return { afterClosed: () => of(input) };
	});
}

it('should show a spinner while loading', () => {
	const req = expectList();
	fixture.detectChanges(); // not whenStable(): it would wait for the pending request
	expect(element.querySelector('mat-progress-spinner')).not.toBeNull();
	req.flush(page([]));
});

it('should reload from the first batch with the filters chosen', async () => {
	await flushList([a, b]);
	filters()!.filters.set({ name: 'mer', month: new Date(2026, 8, 1) }); // not a harness: it would hang
	expect(asked(expectList())).toBe('name=mer&dateRef=2026-09-01&orderBy=name&asc=true&page=1&pageSize=50');
});

it('should ask for the next 50 once the end of the rows is in view', async () => {
	expectList().flush(page(items(50), 120));
	await fixture.whenStable();
	FakeIntersectionObserver.setVisible(true);
	await settle();
	const req = expectList();
	expect(asked(req)).toBe('orderBy=name&asc=true&page=2&pageSize=50');
	FakeIntersectionObserver.setVisible(false); // or the batch after it is asked at once
	req.flush(page(items(50, 50), 120));
	await fixture.whenStable();
	expect(counter()).toBe('120 ...');
});

it('should show the API error detail and not reload when saving fails', () => {
	dialogReturns(input);
	button('Nova ...').click();
	httpTesting.expectOne(baseUrl).flush({ status: 409, detail: 'Já existe ...' }, { status: 409, statusText: 'Conflict' });
	expect(snackBar.open).toHaveBeenCalledWith('Já existe ...', 'Fechar', { duration: 5000 });
	expectNoListRequest();
});
// undo: after the DELETE and its reload, snackBarAction.next(), then expect the POST that recreates it
// sort: sortBy('Saldo'); expect(asked(expectList())).toBe('orderBy=balance&asc=false&page=1&pageSize=50')
// reload: headerButton('Recarregar')!.click(); listRequests() asks for what is loaded in pages of 100
// selection: click 'th input[type="checkbox"]' or the row's 'input[aria-label="Selecionar ..."]', await whenStable(), check counter()
```

## App shell / router

Model: `app.spec.ts`. Register each route with a blank component so links resolve and `routerLinkActive` works; navigate with `TestBed.inject(Router).navigateByUrl(...)` then `await fixture.whenStable()`; assert `href`, text and `aria-current="page"`. A new sidenav link means updating the `links()` expectations there.

Real routes — model: `app.routes.spec.ts`. To check redirects and lazy routes as declared, provide `provideRouter(routes)` (no blank components), `await router.navigateByUrl(...)` and assert the result and `router.url`. Every page the navigation lazy-loads gets a side-effect import at the top of the spec, with the reason in a comment:

```ts
import { routes } from './app.routes';
// Loads the page and its Material dependencies at import time, as the other specs do,
// so the test only times the navigation.
import './transactions/pages/transactions-page/transactions-page';
```

Without it, the first `loadComponent` imports the page and its dependencies inside the test and, under the load of the full suite, can exceed the 5 s timeout (`front/docs/bugs/teste-de-rota-raiz-intermitente/`).
