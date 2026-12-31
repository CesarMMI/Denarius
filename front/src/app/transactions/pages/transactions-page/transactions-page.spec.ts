import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { provideLocale } from '../../../core/providers/locale.providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDatepicker } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';
import { Params, provideRouter, Router } from '@angular/router';
import { Observable, Subject, of } from 'rxjs';
import { Mock } from 'vitest';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { buildCategory } from '../../../shared/categories/category-fixture';
import { DeleteSelectedButton } from '../../components/delete-selected-button/delete-selected-button';
import {
	DeleteSelectedDialog,
	DeleteSelectedDialogData,
} from '../../components/delete-selected-dialog/delete-selected-dialog';
import { TransactionForm } from '../../components/transaction-form/transaction-form';
import { TransactionsFilters } from '../../components/transactions-filters/transactions-filters';
import { buildTransaction } from '../../testing/transaction-fixture';
import { LateChanges } from '../../../shared/late-changes/late-changes';
import { FakeIntersectionObserver } from '../../../shared/paging/testing/fake-intersection-observer';
import { PagedList } from '../../../shared/paging/paged-list';
import { FORM_DIALOG } from '../../../shared/unsaved-changes/unsaved-changes';
import { Transaction } from '../../types/transaction';
import { TransactionsPage } from './transactions-page';

registerLocaleData(localePt);

const MERCADO_ID = '3f2a1c4e-0000-4000-8000-0000000000a1';
const SALARIO_ID = '3f2a1c4e-0000-4000-8000-0000000000a2';
const FEIRA_ID = '7b1d2e3f-0000-4000-8000-0000000000b1';
const PAO_ID = '7b1d2e3f-0000-4000-8000-0000000000b2';
const PAGAMENTO_ID = '7b1d2e3f-0000-4000-8000-0000000000b3';
const CRIADA_ID = '7b1d2e3f-0000-4000-8000-0000000000b9';
const RESTAURADA_ID = '7b1d2e3f-0000-4000-8000-0000000000ba';
const CORRENTE_ID = '7c1d2e3f-0000-4000-8000-0000000000c1';
const POUPANCA_ID = '7c1d2e3f-0000-4000-8000-0000000000c2';

describe('TransactionsPage', () => {
	const baseUrl = 'transactions';
	const categoriesUrl = 'categories';
	const accountsUrl = 'accounts';
	const mercado = buildCategory({ id: MERCADO_ID, name: 'Mercado', color: '#43A047' });
	const salario = buildCategory({ id: SALARIO_ID, name: 'Salário', color: '#1E88E5' });
	const corrente = buildAccount({ id: CORRENTE_ID, name: 'Conta corrente', color: '#8E24AA' });
	const poupanca = buildAccount({ id: POUPANCA_ID, name: 'Poupança', color: '#00897B' });
	const feira = buildTransaction({
		id: FEIRA_ID,
		description: 'Feira',
		categoryId: MERCADO_ID,
		accountId: CORRENTE_ID,
		value: -186.42,
		date: '2026-09-24',
	});
	const pao = buildTransaction({
		id: PAO_ID,
		description: 'Pão',
		categoryId: MERCADO_ID,
		accountId: CORRENTE_ID,
		value: -12.5,
		date: '2026-09-24',
	});
	const pagamento = buildTransaction({
		id: PAGAMENTO_ID,
		description: 'Salário',
		categoryId: SALARIO_ID,
		accountId: POUPANCA_ID,
		value: 8600,
		date: '2026-09-05',
	});

	let fixture: ComponentFixture<TransactionsPage>;
	let element: HTMLElement;
	let httpTesting: HttpTestingController;
	let dialog: { open: ReturnType<typeof vi.fn> };
	let snackBar: { open: ReturnType<typeof vi.fn> };
	let snackBarAction: Subject<void>;

	/** Opens the page at `/` with the query params, as a link does; `realDialog` keeps Material's, to follow the focus. */
	async function create(queryParams: Params = {}, { realDialog = false } = {}) {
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
				...(realDialog ? [] : [{ provide: MatDialog, useValue: dialog }]),
				{ provide: MatSnackBar, useValue: snackBar },
			],
		});

		httpTesting = TestBed.inject(HttpTestingController);
		await TestBed.inject(Router).navigate(['/'], { queryParams });
		fixture = TestBed.createComponent(TransactionsPage);
		element = fixture.nativeElement;
	}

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

	function expectCategories(): TestRequest {
		TestBed.tick();
		return httpTesting.expectOne((req) => req.method === 'GET' && req.url === categoriesUrl);
	}

	function expectAccounts(): TestRequest {
		TestBed.tick();
		return httpTesting.expectOne((req) => req.method === 'GET' && req.url === accountsUrl);
	}

	/** A page of a list; the total counts every page. */
	function page<T>(items: T[], total = items.length): PagedList<T> {
		return { items, total };
	}

	async function flushList(transactions: Transaction[]) {
		expectList().flush(page(transactions));
		await fixture.whenStable();
	}

	/** Answers the first load: the transactions, and the categories and accounts used for names, colors, filters and the form. */
	async function load(transactions: Transaction[]) {
		expectCategories().flush(page([mercado, salario]));
		expectAccounts().flush(page([corrente, poupanca]));
		await flushList(transactions);
	}

	function column(name: string) {
		return Array.from(element.querySelectorAll(`tr[mat-row] .mat-column-${name}`)).map((cell) =>
			cell.textContent?.trim(),
		);
	}

	function noDataRow() {
		return element.querySelector('td[colspan]')?.textContent?.trim();
	}

	function spinner() {
		return element.querySelector('mat-progress-spinner');
	}

	function button(text: string) {
		return Array.from(element.querySelectorAll('button')).find((b) => b.textContent?.trim().endsWith(text))!;
	}

	function headerButton(label: string) {
		return element.querySelector<HTMLButtonElement>(`app-page-header button[aria-label="${label}"]`);
	}

	/** Clicks the header of a column; sorting changes the query, so nothing waits for the new rows here. */
	function sortBy(label: string) {
		Array.from(element.querySelectorAll<HTMLElement>('th.mat-sort-header'))
			.find((th) => th.textContent?.trim() === label)!
			.click();
	}

	function headerCheckbox() {
		return element.querySelector<HTMLInputElement>('th input[type="checkbox"]')!;
	}

	function rowCheckbox(name: string) {
		return element.querySelector<HTMLInputElement>(`tr[mat-row] input[aria-label="${name}"]`)!;
	}

	function rowCheckboxes() {
		return Array.from(element.querySelectorAll<HTMLInputElement>('tr[mat-row] input[type="checkbox"]'));
	}

	/** What the counter says under the table. */
	function counter() {
		return element.querySelector('app-list-counter')?.textContent?.trim();
	}

	/** Lets the observer notify (it does after the current task). */
	function settle() {
		return new Promise((resolve) => setTimeout(resolve));
	}

	function tooltip(target: HTMLElement) {
		return fixture.debugElement
			.queryAll(By.directive(MatTooltip))
			.find((el) => el.nativeElement === target)!
			.injector.get(MatTooltip).message;
	}

	function rowButton(row: number, label: 'Editar' | 'Excluir') {
		return element.querySelectorAll<HTMLButtonElement>(`tr[mat-row] button[aria-label="${label}"]`)[row];
	}

	function filters(): TransactionsFilters | undefined {
		return fixture.debugElement.query(By.directive(TransactionsFilters))?.componentInstance;
	}

	/** Answers the form as the user would: saves `input` through the `save` the page gave it, or cancels. */
	function dialogReturns(input: unknown) {
		dialog.open.mockImplementation(
			(_form: unknown, config: { data: { save: (input: unknown) => Observable<unknown> } }) => {
				// A refusal leaves the form open, and the page shows the error.
				if (input) config.data.save(input).subscribe({ error: () => undefined });
				return { afterClosed: () => of(input) };
			},
		);
	}

	describe('loading', () => {
		beforeEach(() => create());

		it('should request the first 50 most recent transactions and all the categories when opened', async () => {
			expect(asked(expectList())).toBe('orderBy=date&asc=false&page=1&pageSize=50');
			expect(expectCategories().request.params.toString()).toBe('orderBy=name&asc=true&page=1&pageSize=100');
			expect(expectAccounts().request.params.toString()).toBe('orderBy=name&asc=true&page=1&pageSize=100');
		});

		it('should show a spinner while loading', async () => {
			const req = expectList();
			expectCategories().flush(page([]));
			expectAccounts().flush(page([]));
			fixture.detectChanges();

			expect(spinner()).not.toBeNull();
			req.flush(page([]));
		});

		it('should list the transactions in the API order with their category', async () => {
			await load([feira, pao, pagamento]);

			expect(column('description')).toEqual(['Feira', 'Pão', 'Salário']);
			expect(column('category')).toEqual(['Mercado', 'Mercado', 'Salário']);
			expect(column('account')).toEqual(['Conta corrente', 'Conta corrente', 'Poupança']);
			expect(spinner()).toBeNull();
		});

		it('should say the transactions failed to load when the accounts fail', async () => {
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(null, { status: 500, statusText: 'Server Error' });
			await flushList([feira]);

			expect(noDataRow()).toBe('Não foi possível carregar as transações.');
			expect(column('description')).toEqual([]);
		});

		it('should disable "Nova transação" until the accounts first load', async () => {
			expectCategories().flush(page([mercado, salario]));
			expectList().flush(page([feira]));
			const accounts = expectAccounts();
			// `whenStable()` would wait on the accounts still loading.
			fixture.detectChanges();

			expect(button('Nova transação').disabled).toBe(true);

			accounts.flush(page([corrente]));
			await fixture.whenStable();
			expect(button('Nova transação').disabled).toBe(false);
		});

		it('should not open the form while the accounts failed to load', async () => {
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(null, { status: 500, statusText: 'Server Error' });
			await flushList([feira]);

			button('Nova transação').click();

			expect(dialog.open).not.toHaveBeenCalled();
			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível carregar as contas. Tente novamente.', 'Fechar', {
				duration: 5000,
			});
		});

		it('should not open the form without any account, and offer to see the accounts', async () => {
			const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([]));
			await flushList([]);

			button('Nova transação').click();

			expect(dialog.open).not.toHaveBeenCalled();
			expect(snackBar.open).toHaveBeenCalledWith('Cadastre uma conta antes de registrar uma transação.', 'Ver contas', {
				duration: 5000,
			});
			snackBarAction.next();
			expect(navigate).toHaveBeenCalledWith('/accounts');
		});

		it('should not open the form without any category, and offer to see the categories', async () => {
			const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
			expectCategories().flush(page([]));
			expectAccounts().flush(page([corrente]));
			await flushList([]);

			button('Nova transação').click();

			expect(dialog.open).not.toHaveBeenCalled();
			expect(snackBar.open).toHaveBeenCalledWith(
				'Cadastre uma categoria antes de registrar uma transação.',
				'Ver categorias',
				{ duration: 5000 },
			);
			snackBarAction.next();
			expect(navigate).toHaveBeenCalledWith('/categories');
		});

		it('should ask for an account first without any account nor category', async () => {
			expectCategories().flush(page([]));
			expectAccounts().flush(page([]));
			await flushList([]);

			button('Nova transação').click();

			expect(dialog.open).not.toHaveBeenCalled();
			expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
				'Cadastre uma conta antes de registrar uma transação.',
				'Ver contas',
				{ duration: 5000 },
			);
		});

		it('should disable "Nova transação" until the categories first load', async () => {
			const categories = expectCategories();
			expectList().flush(page([feira]));
			expectAccounts().flush(page([corrente]));
			// `whenStable()` would wait on the categories still loading.
			await settle();
			fixture.detectChanges();

			expect(button('Nova transação').disabled).toBe(true);

			categories.flush(page([mercado, salario]));
			await fixture.whenStable();
			expect(button('Nova transação').disabled).toBe(false);
		});

		it('should say when there are no transactions', async () => {
			await load([]);

			expect(noDataRow()).toBe('Nenhuma transação encontrada.');
		});

		it('should show an error and reload the lists from the header', async () => {
			expectCategories().flush(null, { status: 500, statusText: 'Server Error' });
			expectAccounts().flush(page([corrente, poupanca]));
			await flushList([feira]);

			expect(noDataRow()).toBe('Não foi possível carregar as transações.');
			expect(column('description')).toEqual([]);

			headerButton('Recarregar')!.click();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			await flushList([feira]);

			expect(column('description')).toEqual(['Feira']);
			expect(column('category')).toEqual(['Mercado']);
		});

		it('should keep the rows in sight while reloading from the header', async () => {
			await load([feira, pagamento]);

			headerButton('Recarregar')!.click();
			fixture.detectChanges();

			expect(column('description')).toEqual(['Feira', 'Salário']);
			expect(spinner()).toBeNull();

			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			// Two rows are loaded, so the reload asks for them in one page of 100 (FR-018, SC-006).
			const reload = expectList();
			expect(asked(reload)).toBe('orderBy=date&asc=false&page=1&pageSize=100');
			reload.flush(page([pagamento]));
			await fixture.whenStable();
			expect(column('description')).toEqual(['Salário']);
		});

		it('should show the error, as the first load does, when a reload fails (FR-018)', async () => {
			await load([feira, pagamento]);

			headerButton('Recarregar')!.click();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			expectList().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			expect(column('description')).toEqual([]);
			expect(noDataRow()).toBe('Não foi possível carregar as transações.');
		});

		it('should say nothing in the counter while the first batch loads or when the list fails', async () => {
			const req = expectList();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			fixture.detectChanges();
			expect(counter()).toBe('');

			req.flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();
			expect(counter()).toBe('');
		});

		it('should have no paginator, no sort menu and no button of the filters (FR-020, FR-027, FR-029)', async () => {
			await load([feira]);

			expect(element.querySelector('app-list-paginator, mat-paginator')).toBeNull();
			expect(element.querySelector('[aria-haspopup="menu"]')).toBeNull();
			expect(headerButton('Exibir filtros')).toBeNull();
			expect(headerButton('Ocultar filtros')).toBeNull();
			expect(headerButton('Ordenar: Mais recentes primeiro')).toBeNull();
		});

		it('should not open the form while the categories failed to load', async () => {
			expectCategories().flush(null, { status: 500, statusText: 'Server Error' });
			expectAccounts().flush(page([corrente, poupanca]));
			await flushList([feira]);

			button('Nova transação').click();

			expect(dialog.open).not.toHaveBeenCalled();
			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível carregar as categorias. Tente novamente.', 'Fechar', {
				duration: 5000,
			});
		});
	});

	describe('filters', () => {
		beforeEach(async () => {
			await create();
			await load([feira, pao, pagamento]);
		});

		it('should always be in view, with the categories and the accounts, without a button to show or hide them (FR-029)', () => {
			expect(filters()).toBeDefined();
			expect(element.querySelector('mat-card.filters app-transactions-filters')).not.toBeNull();
			expect(filters()!.categories()).toEqual([mercado, salario]);
			expect(filters()!.accounts()).toEqual([corrente, poupanca]);
		});

		it('should reload from the first batch with the filters chosen', async () => {
			filters()!.filters.set({
				description: 'fei',
				type: 'out',
				categoryId: MERCADO_ID,
				accountId: CORRENTE_ID,
				month: new Date(2026, 8, 1),
			});

			expect(asked(expectList())).toBe(
				`description=fei&type=out&categoryId=${MERCADO_ID}&accountId=${CORRENTE_ID}&dateRef=2026-09-01&orderBy=date&asc=false&page=1&pageSize=50`,
			);
		});

		it('should not fetch the categories nor the accounts again when the filters change', async () => {
			filters()!.filters.update((chosen) => ({ ...chosen, accountId: POUPANCA_ID }));
			expectList().flush(page([pagamento]));
			await fixture.whenStable();

			httpTesting.expectNone((req) => req.url === categoriesUrl || req.url === accountsUrl);
		});
	});

	describe('filters, when nothing changes', () => {
		beforeEach(async () => {
			await create();
			await load([feira, pao, pagamento]);
		});

		function descriptionInput() {
			return element.querySelector<HTMLInputElement>('app-transactions-filters input[matInput]')!;
		}

		/** Typed in the DOM: a harness would wait on the request the typing may send. */
		function typeDescription(text: string) {
			descriptionInput().value = text;
			descriptionInput().dispatchEvent(new Event('input'));
		}

		function pause() {
			return new Promise((resolve) => setTimeout(resolve, 300));
		}

		function pickMonth(month: Date) {
			const datepicker: MatDatepicker<Date> = fixture.debugElement.query(By.directive(MatDatepicker)).componentInstance;
			datepicker.monthSelected.emit(month);
		}

		async function applyDescription(text: string) {
			typeDescription(text);
			await pause();
			const req = expectList();
			expect(req.request.params.get('description')).toBe(text);
			req.flush(page([feira]));
			await fixture.whenStable();
		}

		it('should not reload when the description is typed again as the text applied', async () => {
			await applyDescription('fei');

			typeDescription('fe');
			typeDescription('fei');
			await pause();

			expectNoListRequest();
		});

		it('should not reload when leaving the description field after the text applied did not change', async () => {
			await applyDescription('fei');
			typeDescription('fe');
			typeDescription('fei');
			await pause();
			// Answers what the typing may have sent; the test above covers it.
			TestBed.tick();
			httpTesting.match((req) => req.method === 'GET' && req.url === baseUrl).forEach((req) => req.flush(page([feira])));

			descriptionInput().dispatchEvent(new Event('blur'));

			expectNoListRequest();
		});

		it('should not reload when the month in use is picked again', async () => {
			pickMonth(new Date(2026, 8, 1));
			const req = expectList();
			expect(req.request.params.get('dateRef')).toBe('2026-09-01');
			req.flush(page([feira]));
			await fixture.whenStable();

			pickMonth(new Date(2026, 8, 1));

			expectNoListRequest();
		});
	});

	it('should filter by the category given in the query string, with the filters in view', async () => {
		await create({ categoryId: SALARIO_ID });

		const req = expectList();
		expect(req.request.params.get('categoryId')).toBe(SALARIO_ID);
		req.flush(page([pagamento]));
		expectCategories().flush(page([mercado, salario]));
		expectAccounts().flush(page([corrente, poupanca]));
		await fixture.whenStable();

		const category = Array.from(element.querySelectorAll('mat-form-field')).find(
			(field) => field.querySelector('mat-label')?.textContent === 'Categoria',
		);
		expect(category!.textContent).toContain('Salário');
	});

	it('should filter by the account given in the query string, with the filters in view', async () => {
		await create({ accountId: POUPANCA_ID, month: '2026-09' });

		const req = expectList();
		expect(req.request.params.get('accountId')).toBe(POUPANCA_ID);
		expect(req.request.params.get('dateRef')).toBe('2026-09-01');
		req.flush(page([pagamento]));
		expectCategories().flush(page([mercado, salario]));
		expectAccounts().flush(page([corrente, poupanca]));
		await fixture.whenStable();

		const account = Array.from(element.querySelectorAll('mat-form-field')).find(
			(field) => field.querySelector('mat-label')?.textContent === 'Conta',
		);
		expect(account!.textContent).toContain('Poupança');
	});

	it('should start a new transaction in the account of the filter in use', async () => {
		await create({ accountId: POUPANCA_ID });
		await load([pagamento]);
		dialogReturns(undefined);

		button('Nova transação').click();

		expect(dialog.open).toHaveBeenCalledWith(TransactionForm, {
			...FORM_DIALOG,
			data: {
				transaction: undefined,
				categories: expect.any(Function),
				accounts: expect.any(Function),
				accountId: POUPANCA_ID,
				save: expect.any(Function),
			},
		});
	});

	it('should filter by the month given in the query string, with the filters in view', async () => {
		await create({ month: '2026-09' });

		const req = expectList();
		expect(req.request.params.get('dateRef')).toBe('2026-09-01');
		req.flush(page([feira, pao, pagamento]));
		expectCategories().flush(page([mercado, salario]));
		expectAccounts().flush(page([corrente, poupanca]));
		await fixture.whenStable();

		expect(element.querySelector<HTMLInputElement>('app-month-field input')!.value).toBe('09/2026');
	});

	it('should ignore a month in the query string that is not YYYY-MM', async () => {
		await create({ month: 'setembro' });

		const req = expectList();
		expect(req.request.params.has('dateRef')).toBe(false);
		req.flush(page([]));
		expectCategories().flush(page([mercado, salario]));
		expectAccounts().flush(page([corrente, poupanca]));
		await fixture.whenStable();
		expect(filters()).toBeDefined();
		expect(element.querySelector<HTMLInputElement>('app-month-field input')!.value).toBe('');
	});

	describe('category in the query string', () => {
		function categoryField() {
			return Array.from(element.querySelectorAll('mat-form-field')).find(
				(field) => field.querySelector('mat-label')?.textContent === 'Categoria',
			);
		}

		it('should say the transactions failed to load when the API refuses a category that is not a UUID', async () => {
			await create({ categoryId: 'nao-e-uuid' });

			const req = expectList();
			expect(req.request.params.get('categoryId')).toBe('nao-e-uuid');
			req.flush(
				{
					type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
					title: 'One or more validation errors occurred.',
					status: 400,
					errors: { categoryId: ["The value 'nao-e-uuid' is not valid."] },
				},
				{ status: 400, statusText: 'Bad Request' },
			);
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			await fixture.whenStable();

			expect(noDataRow()).toBe('Não foi possível carregar as transações.');
			expect(filters()).toBeDefined();
			expect(categoryField()!.querySelector('.mat-mdc-select-value')!.textContent!.trim()).toBe('');
		});

		it('should say there are no transactions for a category that does not exist', async () => {
			const unknownId = '3f2a1c4e-0000-4000-8000-0000000000ff';
			await create({ categoryId: unknownId });

			const req = expectList();
			expect(req.request.params.get('categoryId')).toBe(unknownId);
			req.flush(page([]));
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			await fixture.whenStable();

			expect(noDataRow()).toBe('Nenhuma transação encontrada.');
		});

		it('should filter by the category and the month together, showing both', async () => {
			await create({ categoryId: SALARIO_ID, month: '2026-09' });

			const req = expectList();
			expect(req.request.params.get('categoryId')).toBe(SALARIO_ID);
			expect(req.request.params.get('dateRef')).toBe('2026-09-01');
			req.flush(page([pagamento]));
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			await fixture.whenStable();

			expect(filters()).toBeDefined();
			expect(categoryField()!.textContent).toContain('Salário');
			expect(element.querySelector<HTMLInputElement>('app-month-field input')!.value).toBe('09/2026');
		});
	});

	describe('layout', () => {
		beforeEach(async () => {
			await create({ month: '2026-09' });
			await load([feira, pagamento]);
		});

		it('should keep the header, the filters and the counter outside the scrolling rows, with the end of the rows inside', async () => {
			const table = element.querySelector<HTMLElement>('mat-card.table')!;
			const rows = table.querySelector<HTMLElement>('.rows')!;

			expect(element.querySelector('app-page-header')).not.toBeNull();
			expect(element.querySelector('mat-card.filters app-transactions-filters')).not.toBeNull();
			expect(table.querySelector('app-page-header')).toBeNull();
			expect(table.querySelector('mat-card.filters')).toBeNull();
			expect(rows.querySelector('app-transactions-table')).not.toBeNull();
			expect(rows.querySelector('app-list-more')).not.toBeNull();
			expect(table.querySelector(':scope > app-list-counter')).not.toBeNull();
			expect(table.querySelector('app-list-paginator')).toBeNull();

			expect(getComputedStyle(table).flexGrow).toBe('1');
			const rowsStyle = getComputedStyle(rows);
			expect(rowsStyle.overflow).toBe('auto');
			expect(rowsStyle.flexGrow).toBe('1');
			expect(rowsStyle.getPropertyValue('--mat-table-background-color').trim()).toBe(
				'var(--mat-sys-surface-container-low)',
			);
			expect(getComputedStyle(element).maxHeight).toBe('100%');
		});
	});

	describe('importing', () => {
		beforeEach(async () => {
			await create();
			await load([feira]);
		});

		it('should offer "Importar", linking to the import page, before "Nova transação"', () => {
			const link = element.querySelector<HTMLAnchorElement>('app-page-header a[href="/import"]')!;

			expect(link.textContent).toContain('Importar');
			expect(link.querySelector('mat-icon')?.getAttribute('data-mat-icon-name')).toBe('upload_file');
			const actions = Array.from(element.querySelectorAll('app-page-header .actions > *'));
			expect(actions.indexOf(link)).toBe(actions.indexOf(button('Nova transação')) - 1);
		});
	});

	describe('sorting', () => {
		beforeEach(async () => {
			await create();
			await load([feira, pao, pagamento]);
		});

		it('should start with the most recent first, shown by the arrow of "Data" (FR-027)', () => {
			const ariaSorts = Array.from(element.querySelectorAll('th')).map((th) => th.getAttribute('aria-sort'));

			// select, Data, Descrição, Categoria, Conta, Valor, actions
			expect(ariaSorts).toEqual([null, 'descending', 'none', 'none', 'none', 'none', null]);
		});

		it('should invert the direction of the column in use, from the first batch', () => {
			sortBy('Data');

			expect(asked(expectList())).toBe('orderBy=date&asc=true&page=1&pageSize=50');
		});

		it.each([
			['Descrição', 'description', true],
			['Categoria', 'categoryName', true],
			['Conta', 'accountName', true],
			['Valor', 'value', false],
		])('should reload from the first batch sorted by "%s" (the API field %s)', async (label, orderBy, asc) => {
			sortBy(label);

			const req = expectList();
			expect(asked(req)).toBe(`orderBy=${orderBy}&asc=${asc}&page=1&pageSize=50`);
			req.flush(page([pao, feira, pagamento]));
			await fixture.whenStable();
			expect(column('description')).toEqual(['Pão', 'Feira', 'Salário']);
		});

		it('should not fetch the categories nor the accounts again when the sort changes', async () => {
			sortBy('Valor');
			expectList().flush(page([pagamento]));
			await fixture.whenStable();

			httpTesting.expectNone((req) => req.url === categoriesUrl || req.url === accountsUrl);
		});
	});

	describe('saving', () => {
		const input = {
			description: 'Pão',
			categoryId: MERCADO_ID,
			accountId: CORRENTE_ID,
			value: -12.5,
			date: '2026-09-24',
		};

		beforeEach(async () => {
			await create();
			await load([feira, pagamento]);
		});

		it('should create a transaction from the form and reload', async () => {
			dialogReturns(input);
			button('Nova transação').click();

			expect(dialog.open).toHaveBeenCalledWith(TransactionForm, {
				...FORM_DIALOG,
				data: {
					transaction: undefined,
					categories: expect.any(Function),
					accounts: expect.any(Function),
					accountId: '',
					save: expect.any(Function),
				},
			});
			const req = httpTesting.expectOne(baseUrl);
			expect(req.request.method).toBe('POST');
			expect(req.request.body).toEqual(input);
			req.flush(buildTransaction({ id: CRIADA_ID, ...input }), { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenCalledWith('Transação criada.', undefined, { duration: 3000 });
			await flushList([feira, buildTransaction({ id: CRIADA_ID, ...input }), pagamento]);
			expect(column('description')).toContain('Pão');
		});

		describe('when something no longer exists (FR-053)', () => {
			function formLists() {
				const { categories, accounts } = dialog.open.mock.lastCall![1].data;
				return { categories: categories(), accounts: accounts() };
			}

			function refuse(status: number) {
				dialogReturns(input);
				button('Nova transação').click();
				expect(formLists()).toEqual({ categories: [mercado, salario], accounts: [corrente, poupanca] });
				httpTesting.expectOne(baseUrl).flush({ detail: 'Recusada.' }, { status, statusText: 'Error' });
				TestBed.tick();
			}

			it('should read the page again, changing what the form offers', async () => {
				refuse(404);
				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('Recusada.', 'Fechar', { duration: 5000 });

				expectCategories().flush(page([salario]));
				expectAccounts().flush(page([corrente]));
				await flushList([pagamento]);

				expect(formLists()).toEqual({ categories: [salario], accounts: [corrente] });
				expect(column('description')).toEqual(['Salário']);
			});

			it('should keep what the form offers when the lists fail to load', async () => {
				refuse(404);

				expectCategories().error(new ProgressEvent('error'));
				expectAccounts().error(new ProgressEvent('error'));
				await flushList([feira, pagamento]);

				expect(formLists()).toEqual({ categories: [mercado, salario], accounts: [corrente, poupanca] });
			});

			it.each([400, 500])('should not read anything on another refusal (%i)', (status) => {
				refuse(status);

				httpTesting.expectNone((req) => [categoriesUrl, accountsUrl].includes(req.url));
				expectNoListRequest();
			});
		});

		it('should update the transaction edited and reload', async () => {
			dialogReturns(input);
			rowButton(0, 'Editar').click();

			expect(dialog.open).toHaveBeenCalledWith(TransactionForm, {
				...FORM_DIALOG,
				data: {
					transaction: feira,
					categories: expect.any(Function),
					accounts: expect.any(Function),
					accountId: '',
					save: expect.any(Function),
				},
			});
			const req = httpTesting.expectOne(`${baseUrl}/${feira.id}`);
			expect(req.request.method).toBe('PUT');
			expect(req.request.body).toEqual(input);
			req.flush({ ...feira, ...input });

			expect(snackBar.open).toHaveBeenCalledWith('Transação salva.', undefined, { duration: 3000 });
			await flushList([{ ...feira, ...input }, pagamento]);
		});

		it.each([
			['description', { description: 'feira' }],
			['type', { type: 'in' }],
			['category', { categoryId: SALARIO_ID }],
			['account', { accountId: POUPANCA_ID }],
			['month', { month: new Date(2026, 7, 1) }],
		] as const)('should say it is not in the list when the %s of the filters leaves it out', async (_, filter) => {
			filters()!.filters.update((current) => ({ ...current, ...filter }));
			await flushList([]);
			dialogReturns(input);
			button('Nova transação').click();
			httpTesting.expectOne(baseUrl).flush(buildTransaction({ id: CRIADA_ID, ...input }));

			expect(snackBar.open).toHaveBeenCalledWith(
				'Transação criada, mas ela não aparece com os filtros em uso.',
				undefined,
				{ duration: 5000 },
			);
			await flushList([]);
		});

		it('should say it is not in the list anymore when the edited transaction no longer meets the filters', async () => {
			filters()!.filters.update((current) => ({ ...current, categoryId: feira.categoryId }));
			await flushList([feira]);
			dialogReturns({ ...input, categoryId: SALARIO_ID });
			rowButton(0, 'Editar').click();
			httpTesting.expectOne(`${baseUrl}/${feira.id}`).flush({ ...feira, ...input, categoryId: SALARIO_ID });

			expect(snackBar.open).toHaveBeenCalledWith(
				'Transação salva, mas ela não aparece com os filtros em uso.',
				undefined,
				{ duration: 5000 },
			);
			await flushList([]);
		});

		it('should not say so when the transaction meets every filter, whatever the case and the accents', async () => {
			filters()!.filters.set({
				description: ' PAO ',
				type: 'out',
				categoryId: MERCADO_ID,
				accountId: CORRENTE_ID,
				month: new Date(2026, 8, 1),
			});
			await flushList([feira]);
			dialogReturns(input);
			rowButton(0, 'Editar').click();
			httpTesting.expectOne(`${baseUrl}/${feira.id}`).flush({ ...feira, ...input });

			expect(snackBar.open).toHaveBeenCalledWith('Transação salva.', undefined, { duration: 3000 });
			await flushList([{ ...feira, ...input }]);
		});

		it('should do nothing when the form is cancelled', async () => {
			dialogReturns(undefined);
			button('Nova transação').click();

			expectNoListRequest();
			httpTesting.expectNone(baseUrl);
			expect(snackBar.open).not.toHaveBeenCalled();
		});

		it('should show the API error detail and not reload when saving fails', async () => {
			dialogReturns(input);
			button('Nova transação').click();

			httpTesting
				.expectOne(baseUrl)
				.flush(
					{ status: 400, title: 'Bad Request', detail: 'O valor da transação não pode ser zero.' },
					{ status: 400, statusText: 'Bad Request' },
				);

			expect(snackBar.open).toHaveBeenCalledWith('O valor da transação não pode ser zero.', 'Fechar', {
				duration: 5000,
			});
			expectNoListRequest();
		});

		it('should show a fallback message when the error has no detail', async () => {
			dialogReturns(input);
			rowButton(0, 'Editar').click();

			httpTesting.expectOne(`${baseUrl}/${feira.id}`).error(new ProgressEvent('error'));

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível salvar a transação.', 'Fechar', { duration: 5000 });
		});
	});

	describe('deleting', () => {
		beforeEach(async () => {
			await create();
			await load([feira, pagamento]);
		});

		function deleteFeira() {
			rowButton(0, 'Excluir').click();
			const req = httpTesting.expectOne(`${baseUrl}/${feira.id}`);
			expect(req.request.method).toBe('DELETE');
			return req;
		}

		it('should delete the transaction, reload and offer to undo', async () => {
			deleteFeira().flush(null, { status: 204, statusText: 'No Content' });

			expect(snackBar.open).toHaveBeenCalledWith('Transação "Feira" excluída.', 'Desfazer', { duration: 10000 });
			await flushList([pagamento]);
			expect(column('description')).toEqual(['Salário']);
		});

		it('should create the transaction again when the deletion is undone', async () => {
			deleteFeira().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([pagamento]);

			snackBarAction.next();

			const req = httpTesting.expectOne(baseUrl);
			expect(req.request.method).toBe('POST');
			expect(req.request.body).toEqual({
				description: feira.description,
				categoryId: feira.categoryId,
				accountId: feira.accountId,
				value: feira.value,
				date: feira.date,
			});
			req.flush({ ...feira, id: RESTAURADA_ID }, { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenCalledWith('Transação "Feira" restaurada.', undefined, { duration: 3000 });
			await flushList([{ ...feira, id: RESTAURADA_ID }, pagamento]);
			expect(column('description')).toEqual(['Feira', 'Salário']);
		});

		it('should offer to restore it again, with the same data, when the API does not answer', async () => {
			deleteFeira().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([pagamento]);
			// Each message has its own action.
			const retry = new Subject<void>();
			snackBar.open.mockReturnValue({ onAction: () => retry });

			snackBarAction.next();
			const first = httpTesting.expectOne(baseUrl);
			first.error(new ProgressEvent('error'));
			expect(snackBar.open).toHaveBeenLastCalledWith('Não foi possível restaurar a transação "Feira".', 'Tentar de novo', {
				duration: 10000,
			});

			retry.next();
			const second = httpTesting.expectOne(baseUrl);
			expect(second.request.method).toBe('POST');
			expect(second.request.body).toEqual(first.request.body);
			second.flush({ ...feira, id: RESTAURADA_ID }, { status: 201, statusText: 'Created' });
			await flushList([{ ...feira, id: RESTAURADA_ID }, pagamento]);
		});

		it('should show a fallback message and keep the list when the deletion fails without a detail', async () => {
			deleteFeira().error(new ProgressEvent('error'));

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível excluir a transação.', 'Fechar', { duration: 5000 });
			TestBed.tick();
			httpTesting.expectNone((req) => req.method === 'GET' && req.url === baseUrl);
		});

		it.each([
			[
				'the API error detail',
				(req: TestRequest) =>
					req.flush(
						{ status: 404, title: 'Not Found', detail: 'Categoria não encontrada.' },
						{ status: 404, statusText: 'Not Found' },
					),
				['Não foi possível restaurar a transação "Feira". Categoria não encontrada.', 'Fechar', { duration: 5000 }],
			],
			[
				'a fallback message',
				(req: TestRequest) => req.error(new ProgressEvent('error')),
				['Não foi possível restaurar a transação "Feira".', 'Tentar de novo', { duration: 10000 }],
			],
		])('should show %s and not reload when undoing fails', async (_, fail, message) => {
			deleteFeira().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([pagamento]);

			snackBarAction.next();
			const req = httpTesting.expectOne(baseUrl);
			expect(req.request.method).toBe('POST');
			fail(req);

			expect(snackBar.open).toHaveBeenLastCalledWith(...message);
			TestBed.tick();
			httpTesting.expectNone((req) => req.method === 'GET' && req.url === baseUrl);
		});

		it('should show the API error and keep the list when the deletion fails', async () => {
			deleteFeira().flush({ status: 404, detail: 'Transação não encontrada.' }, { status: 404, statusText: 'Not Found' });

			expect(snackBar.open).toHaveBeenCalledWith('Transação não encontrada.', 'Fechar', { duration: 5000 });
			expectNoListRequest();
		});
	});

	describe('deleting, while in progress', () => {
		const noContent = { status: 204, statusText: 'No Content' };

		beforeEach(async () => {
			await create();
			await load([feira, pagamento]);
		});

		function deleteRequests(id: string): TestRequest[] {
			TestBed.tick();
			return httpTesting.match((req) => req.method === 'DELETE' && req.url === `${baseUrl}/${id}`);
		}

		function rowSpinner(row: number) {
			return rowButton(row, 'Excluir').querySelector('mat-progress-spinner');
		}

		function isDisabled(button: HTMLButtonElement) {
			return button.getAttribute('aria-disabled') === 'true';
		}

		function progressBar() {
			return element.querySelector('mat-card.table mat-progress-bar');
		}

		/** The list takes the response in a later task; `whenStable()` would wait on the reload it may send. */
		function settle() {
			return new Promise((resolve) => setTimeout(resolve));
		}

		it('should not send another DELETE when "Excluir" is clicked again before the response', async () => {
			rowButton(0, 'Excluir').click();
			fixture.detectChanges();
			rowButton(0, 'Excluir').click();

			const requests = deleteRequests(feira.id);
			expect(requests).toHaveLength(1);

			requests[0].flush(null, noContent);
			await flushList([pagamento]);
		});

		it('should not send another DELETE after the deletion is accepted and before the list reloads', async () => {
			rowButton(0, 'Excluir').click();
			deleteRequests(feira.id)[0].flush(null, noContent);
			const reload = expectList();
			fixture.detectChanges();

			rowButton(0, 'Excluir').click();

			expect(deleteRequests(feira.id)).toHaveLength(0);
			expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('Transação "Feira" excluída.', 'Desfazer', {
				duration: 10000,
			});
			reload.flush(page([pagamento]));
			await fixture.whenStable();
			expect(column('description')).toEqual(['Salário']);
		});

		it('should disable "Excluir" and show a spinner in the row while it is being deleted', async () => {
			rowButton(0, 'Excluir').click();
			const request = deleteRequests(feira.id)[0];
			fixture.detectChanges();

			expect(isDisabled(rowButton(0, 'Excluir'))).toBe(true);
			expect(rowSpinner(0)).not.toBeNull();

			request.flush(null, noContent);
			await flushList([pagamento]);
		});

		it('should keep "Excluir" of the other rows enabled, without a spinner, while a row is being deleted', async () => {
			rowButton(0, 'Excluir').click();
			const feiraRequest = deleteRequests(feira.id)[0];
			fixture.detectChanges();

			expect(isDisabled(rowButton(1, 'Excluir'))).toBe(false);
			expect(rowSpinner(1)).toBeNull();

			rowButton(1, 'Excluir').click();
			const pagamentoRequests = deleteRequests(pagamento.id);
			expect(pagamentoRequests).toHaveLength(1);

			feiraRequest.flush(null, noContent);
			pagamentoRequests[0].flush(
				{ status: 404, detail: 'Transação não encontrada.' },
				{ status: 404, statusText: 'Not Found' },
			);
			await flushList([pagamento]);
		});

		it('should enable "Excluir" again when the deletion is refused', async () => {
			rowButton(0, 'Excluir').click();
			deleteRequests(feira.id)[0].error(new ProgressEvent('error'));
			await fixture.whenStable();

			expect(isDisabled(rowButton(0, 'Excluir'))).toBe(false);
			expect(rowSpinner(0)).toBeNull();

			rowButton(0, 'Excluir').click();
			const again = deleteRequests(feira.id);
			expect(again).toHaveLength(1);
			again[0].flush(null, noContent);
			await flushList([pagamento]);
		});

		it('should disable "Editar" while the row is being deleted', async () => {
			dialogReturns(undefined);
			rowButton(0, 'Excluir').click();
			const request = deleteRequests(feira.id)[0];
			fixture.detectChanges();

			expect(isDisabled(rowButton(0, 'Editar'))).toBe(true);
			rowButton(0, 'Editar').click();
			expect(dialog.open).not.toHaveBeenCalled();

			request.flush(null, noContent);
			const reload = expectList();
			fixture.detectChanges();

			expect(isDisabled(rowButton(0, 'Editar'))).toBe(true);
			rowButton(0, 'Editar').click();
			expect(dialog.open).not.toHaveBeenCalled();
			expect(isDisabled(rowButton(1, 'Editar'))).toBe(false);

			reload.flush(page([pagamento]));
			await fixture.whenStable();
		});

		describe('restoring', () => {
			const restored = { ...feira, id: RESTAURADA_ID };

			async function undoDeletion() {
				rowButton(0, 'Excluir').click();
				deleteRequests(feira.id)[0].flush(null, noContent);
				await flushList([pagamento]);
				expect(progressBar()).toBeNull();

				snackBarAction.next();
				return httpTesting.expectOne((req) => req.method === 'POST' && req.url === baseUrl);
			}

			it('should show that the restoration is in progress', async () => {
				const request = await undoDeletion();
				fixture.detectChanges();

				expect(progressBar()).not.toBeNull();
				expect(progressBar()!.getAttribute('aria-label')).toBe('Restaurando a transação');

				request.flush(restored, { status: 201, statusText: 'Created' });
				await flushList([restored, pagamento]);
			});

			it('should hide the progress once the restoration is accepted', async () => {
				const request = await undoDeletion();

				request.flush(restored, { status: 201, statusText: 'Created' });
				const reload = expectList();
				fixture.detectChanges();
				expect(progressBar()).toBeNull();

				reload.flush(page([restored, pagamento]));
				await fixture.whenStable();
				expect(column('description')).toEqual(['Feira', 'Salário']);
			});

			it('should hide the progress once the restoration is refused', async () => {
				const request = await undoDeletion();

				request.error(new ProgressEvent('error'));
				await fixture.whenStable();

				expect(progressBar()).toBeNull();
				expectNoListRequest();
			});
		});

		describe('when the list is already loading', () => {
			it('should replace the reload under way when another deletion is accepted', async () => {
				rowButton(0, 'Excluir').click();
				deleteRequests(feira.id)[0].flush(null, noContent);
				const firstReload = expectList();

				rowButton(1, 'Excluir').click();
				deleteRequests(pagamento.id)[0].flush(null, noContent);

				// The first answer would come from before the API saw the payment go, so it is dropped.
				const secondReload = expectList();
				fixture.detectChanges();

				expect(firstReload.cancelled).toBe(true);
				expect(secondReload).not.toBe(firstReload);
				expect(column('description')).toEqual(['Feira', 'Salário']);
				expect(isDisabled(rowButton(1, 'Excluir'))).toBe(true);
				rowButton(1, 'Excluir').click();
				expect(deleteRequests(pagamento.id)).toHaveLength(0);

				secondReload.flush(page([]));
				await fixture.whenStable();
				expect(noDataRow()).toBe('Nenhuma transação encontrada.');
				expectNoListRequest();
			});

			it('should ask for the first batch once when a deletion is accepted while the filters load the list', async () => {
				rowButton(0, 'Excluir').click();
				const request = deleteRequests(feira.id)[0];
				filters()!.filters.set({ description: '', type: 'out', categoryId: '', accountId: '', month: null });
				const filtered = expectList();
				expect(filtered.request.params.get('type')).toBe('out');

				request.flush(null, noContent);
				await settle();
				const reload = expectList();
				expect(filtered.cancelled).toBe(true);
				expect(asked(reload)).toBe('type=out&orderBy=date&asc=false&page=1&pageSize=50');

				reload.flush(page([]));
				await fixture.whenStable();
				expect(noDataRow()).toBe('Nenhuma transação encontrada.');
				expectNoListRequest();
			});
		});
	});

	describe('the lists of categories and accounts', () => {
		it('should go through every page of the categories and of the accounts', async () => {
			await create();
			const many = Array.from({ length: 100 }, (_, i) => buildCategory({ id: `c${i}`, name: `Categoria ${i}` }));

			expectCategories().flush(page(many, 101));
			TestBed.tick();
			httpTesting
				.expectOne((req) => req.url === categoriesUrl && req.params.get('page') === '2')
				.flush(page([mercado], 101));
			expectAccounts().flush(page([corrente, poupanca]));
			await flushList([feira]);

			expect(column('category')).toEqual(['Mercado']);
		});

		it('should fail to load when a later page of the categories fails', async () => {
			await create();
			expectCategories().flush(page([mercado], 101));
			TestBed.tick();
			httpTesting
				.expectOne((req) => req.url === categoriesUrl && req.params.get('page') === '2')
				.flush(null, { status: 500, statusText: 'Server Error' });
			expectAccounts().flush(page([corrente, poupanca]));
			await flushList([feira]);

			expect(noDataRow()).toBe('Não foi possível carregar as transações.');
		});

		it('should keep "Nova transação" disabled until every page of the accounts arrives', async () => {
			await create();
			expectCategories().flush(page([mercado, salario]));
			expectList().flush(page([feira]));
			expectAccounts().flush(page([corrente], 101));
			fixture.detectChanges();

			expect(button('Nova transação').disabled).toBe(true);

			TestBed.tick();
			httpTesting
				.expectOne((req) => req.url === accountsUrl && req.params.get('page') === '2')
				.flush(page([poupanca], 101));
			await fixture.whenStable();
			expect(button('Nova transação').disabled).toBe(false);
		});

		it('should fail when a later page of the accounts fails', async () => {
			await create();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente], 101));
			TestBed.tick();
			httpTesting
				.expectOne((req) => req.url === accountsUrl && req.params.get('page') === '2')
				.flush(null, { status: 500, statusText: 'Server Error' });
			await flushList([feira]);

			expect(noDataRow()).toBe('Não foi possível carregar as transações.');
		});
	});

	describe('the end of the rows', () => {
		/** `count` transactions, `t0`, `t1`... */
		function transactions(count: number, from = 0) {
			return Array.from({ length: count }, (_, i) =>
				buildTransaction({
					id: `t${from + i}`,
					description: `Transação ${from + i}`,
					categoryId: MERCADO_ID,
					accountId: CORRENTE_ID,
				}),
			);
		}

		beforeEach(async () => {
			await create();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			expectList().flush(page(transactions(50), 120));
			await fixture.whenStable();
		});

		it('should show the 50 first rows and the total of the list (scenario 1)', () => {
			expect(column('description')).toHaveLength(50);
			expect(counter()).toBe('120 transações');
			expectNoListRequest();
		});

		it('should ask for the next 50 once the end of the rows is in view, and add them, without asking for the names (scenario 2, SC-010)', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();

			const req = expectList();
			expect(asked(req)).toBe('orderBy=date&asc=false&page=2&pageSize=50');
			httpTesting.expectNone((r) => r.url === categoriesUrl || r.url === accountsUrl);
			FakeIntersectionObserver.setVisible(false);
			req.flush(page(transactions(50, 50), 120));
			await fixture.whenStable();

			expect(column('description')).toHaveLength(100);
			expectNoListRequest();
		});

		it('should stop asking after the last row', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();
			expectList().flush(page(transactions(50, 50), 120));
			await settle();
			expectList().flush(page(transactions(20, 100), 120));
			await settle();

			expect(column('description')).toHaveLength(120);
			expectNoListRequest();
		});

		it('should keep the rows and offer to try again when the next batch fails (scenario 3)', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();
			expectList().flush(null, { status: 500, statusText: 'Server Error' });
			await settle();
			fixture.detectChanges();

			expect(column('description')).toHaveLength(50);
			expect(element.textContent).toContain('Não foi possível carregar mais transações.');
			expectNoListRequest();

			button('Tentar de novo').click();
			const retry = expectList();
			expect(asked(retry)).toBe('orderBy=date&asc=false&page=2&pageSize=50');
			FakeIntersectionObserver.setVisible(false);
			retry.flush(page(transactions(50, 50), 120));
			await fixture.whenStable();
			expect(column('description')).toHaveLength(100);
		});

		it('should reload as many rows as are loaded, in pages of 100, from the header (scenario 5)', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();
			FakeIntersectionObserver.setVisible(false);
			expectList().flush(page(transactions(50, 50), 120));
			await fixture.whenStable();

			headerButton('Recarregar')!.click();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			const reload = listRequests();

			expect(reload.map(asked)).toEqual(['orderBy=date&asc=false&page=1&pageSize=100']);
			reload[0].flush(page(transactions(100), 120));
			await fixture.whenStable();
			expect(column('description')).toHaveLength(100);
			expect(counter()).toBe('120 transações');
		});

		it('should reload as many rows as are loaded when saving, without asking for the names (scenario 5, SC-010)', async () => {
			dialogReturns({
				description: 'Pão',
				categoryId: MERCADO_ID,
				accountId: CORRENTE_ID,
				value: -12.5,
				date: '2026-09-24',
			});
			button('Nova transação').click();
			httpTesting.expectOne(baseUrl).flush(buildTransaction({ id: CRIADA_ID }), { status: 201, statusText: 'Created' });

			const reload = expectList();
			expect(asked(reload)).toBe('orderBy=date&asc=false&page=1&pageSize=100');
			httpTesting.expectNone((r) => r.url === categoriesUrl || r.url === accountsUrl);
			reload.flush(page(transactions(50), 121));
			await fixture.whenStable();
			expect(counter()).toBe('121 transações');
		});
	});

	describe('the counter', () => {
		it('should say how many transactions the list has, in the singular too (FR-021, FR-035)', async () => {
			await create();
			await load([feira, pagamento]);
			expect(counter()).toBe('2 transações');

			headerButton('Recarregar')!.click();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			expectList().flush(page([feira]));
			await fixture.whenStable();
			expect(counter()).toBe('1 transação');
		});

		it('should keep the total while a reload loads', async () => {
			await create();
			await load([feira, pagamento]);

			headerButton('Recarregar')!.click();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			const reload = expectList();
			fixture.detectChanges();

			expect(counter()).toBe('2 transações');
			reload.flush(page([feira, pagamento]));
		});
	});

	describe('selecting', () => {
		const feiraLabel = 'Selecionar Feira de 24/09/2026';
		const paoLabel = 'Selecionar Pão de 24/09/2026';
		const pagamentoLabel = 'Selecionar Salário de 05/09/2026';

		beforeEach(async () => {
			await create();
			await load([feira, pao, pagamento]);
		});

		it('should name the checkbox of each row after its description and date (FR-047)', () => {
			expect(rowCheckboxes().map((box) => box.getAttribute('aria-label'))).toEqual([feiraLabel, paoLabel, pagamentoLabel]);
		});

		it('should select a row with its checkbox and count it (scenario 7)', async () => {
			rowCheckbox(feiraLabel).click();
			await fixture.whenStable();

			expect(rowCheckbox(feiraLabel).checked).toBe(true);
			expect(counter()).toBe('3 transações · 1 selecionada');
			expect(headerCheckbox().indeterminate).toBe(true);
			expectNoListRequest();
		});

		it('should select the loaded rows, then all of the list, then none, without asking the API (scenarios 8 to 10)', async () => {
			headerButton('Recarregar')!.click();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			expectList().flush(page([feira, pao, pagamento], 60));
			await fixture.whenStable();

			headerCheckbox().click();
			await fixture.whenStable();
			expect(counter()).toBe('60 transações · 3 selecionadas');
			expect(headerCheckbox().indeterminate).toBe(true);

			headerCheckbox().click();
			await fixture.whenStable();
			expect(counter()).toBe('60 transações · 60 selecionadas');
			expect(headerCheckbox().checked).toBe(true);

			headerCheckbox().click();
			await fixture.whenStable();
			expect(counter()).toBe('60 transações');
			expectNoListRequest();
			httpTesting.expectNone((r) => r.url === categoriesUrl || r.url === accountsUrl);
		});

		it('should clear the selection when a filter changes (FR-025)', async () => {
			rowCheckbox(feiraLabel).click();
			await fixture.whenStable();

			filters()!.filters.update((chosen) => ({ ...chosen, type: 'out' }));
			expectList().flush(page([feira, pao]));
			await fixture.whenStable();

			expect(counter()).toBe('2 transações');
			expect(rowCheckboxes().every((box) => !box.checked)).toBe(true);
		});

		it('should clear the selection when the sort changes (FR-025)', async () => {
			rowCheckbox(feiraLabel).click();
			await fixture.whenStable();

			sortBy('Valor');
			expectList().flush(page([pagamento, pao, feira]));
			await fixture.whenStable();

			expect(counter()).toBe('3 transações');
			expect(rowCheckboxes().every((box) => !box.checked)).toBe(true);
		});

		it('should keep the selected rows that come back when the list reloads, and drop the others (FR-025)', async () => {
			rowCheckbox(feiraLabel).click();
			rowCheckbox(paoLabel).click();
			await fixture.whenStable();

			headerButton('Recarregar')!.click();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			expectList().flush(page([feira, pagamento]));
			await fixture.whenStable();

			expect(counter()).toBe('2 transações · 1 selecionada');
			expect(rowCheckbox(feiraLabel).checked).toBe(true);
			expect(rowCheckbox(pagamentoLabel).checked).toBe(false);
		});

		it('should keep the selection after deleting another transaction', async () => {
			rowCheckbox(feiraLabel).click();
			await fixture.whenStable();

			rowButton(2, 'Excluir').click();
			httpTesting.expectOne(`${baseUrl}/${pagamento.id}`).flush(null, { status: 204, statusText: 'No Content' });
			expectList().flush(page([feira, pao]));
			await fixture.whenStable();

			expect(counter()).toBe('2 transações · 1 selecionada');
			expect(rowCheckbox(feiraLabel).checked).toBe(true);
		});

		it('should say what the next click on the header does, in the tooltip too', () => {
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar todas as 3');
			expect(tooltip(element.querySelector<HTMLElement>('th mat-checkbox')!)).toBe('Selecionar todas as 3');
		});

		describe('what a reload does not bring', () => {
			async function reloadWith(transactions: Transaction[], total = transactions.length) {
				headerButton('Recarregar')!.click();
				expectCategories().flush(page([mercado, salario]));
				expectAccounts().flush(page([corrente, poupanca]));
				expectList().flush(page(transactions, total));
				await fixture.whenStable();
			}

			/** All of a list of 60 selected through the header, with 3 rows of it loaded. */
			async function selectAllOf60() {
				await reloadWith([feira, pao, pagamento], 60);
				headerCheckbox().click();
				await fixture.whenStable();
				headerCheckbox().click();
				await fixture.whenStable();
			}

			async function uncheck(...names: string[]) {
				names.forEach((name) => rowCheckbox(name).click());
				await fixture.whenStable();
			}

			it('should keep discounting an unselected row, and bring it back unselected (FR-032, SC-009)', async () => {
				await selectAllOf60();
				await uncheck(paoLabel);

				await reloadWith([feira, pagamento], 60);
				expect(counter()).toBe('60 transações · 59 selecionadas');

				await reloadWith([feira, pao, pagamento], 60);
				expect(rowCheckbox(paoLabel).checked).toBe(false);
				expect(rowCheckbox(feiraLabel).checked).toBe(true);
			});

			it('should stop counting an unselected row once it is deleted here (FR-032)', async () => {
				await selectAllOf60();
				await uncheck(paoLabel);

				rowButton(1, 'Excluir').click();
				httpTesting.expectOne(`${baseUrl}/${pao.id}`).flush(null, { status: 204, statusText: 'No Content' });
				expectList().flush(page([feira, pagamento], 59));
				await fixture.whenStable();

				expect(counter()).toBe('59 transações · 59 selecionadas');
			});

			it('should never count fewer than the marked rows on screen (FR-032)', async () => {
				await selectAllOf60();
				await uncheck(paoLabel, pagamentoLabel);

				await reloadWith([feira], 2);

				expect(counter()).toBe('2 transações · 1 selecionada');
			});

			it('should only keep loaded rows selected one by one after a reload that failed and one that worked', async () => {
				await uncheck(feiraLabel, pagamentoLabel);

				headerButton('Recarregar')!.click();
				expectCategories().flush(page([mercado, salario]));
				expectAccounts().flush(page([corrente, poupanca]));
				expectList().flush(null, { status: 500, statusText: 'Server Error' });
				await fixture.whenStable();

				await reloadWith([feira, pao]);

				expect(counter()).toBe('2 transações · 1 selecionada');
				expect(rowCheckbox(feiraLabel).checked).toBe(true);
			});
		});
	});

	describe('deleting the selected', () => {
		const batchUrl = `${baseUrl}/batch/delete`;
		const feiraLabel = 'Selecionar Feira de 24/09/2026';
		const paoLabel = 'Selecionar Pão de 24/09/2026';
		const pagamentoLabel = 'Selecionar Salário de 05/09/2026';
		const loadedRows = [feira, pao, pagamento];
		const loadedIds = [FEIRA_ID, PAO_ID, PAGAMENTO_ID];

		/** The confirmation closes through it, as the dialog does. */
		let closed: Subject<boolean | '' | undefined>;

		/** `count` ids of transactions that are not loaded: `t0`, `t1`... */
		function otherIds(count: number) {
			return Array.from({ length: count }, (_, i) => `t${i}`);
		}

		/** Opens the page with `rows` loaded of a list of `total`. */
		async function open(rows: Transaction[] = loadedRows, total = 120, options = { realDialog: false }) {
			await create({}, options);
			closed = new Subject();
			dialog.open.mockReturnValue({ afterClosed: () => closed });
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			expectList().flush(page(rows, total));
			await fixture.whenStable();
		}

		async function check(...names: string[]) {
			names.forEach((name) => rowCheckbox(name).click());
			await fixture.whenStable();
		}

		/** All of the list, through the header: one click when it is all loaded, two otherwise. */
		async function selectAll() {
			for (let click = 0; click < 2 && !headerCheckbox().checked; click++) {
				headerCheckbox().click();
				await fixture.whenStable();
			}
		}

		function deleteButton() {
			return element.querySelector<HTMLButtonElement>('app-delete-selected-button button');
		}

		function deleteLabel() {
			return deleteButton()?.querySelector('.label')?.textContent?.trim();
		}

		function disabled() {
			return deleteButton()!.getAttribute('aria-disabled') === 'true';
		}

		function progress() {
			return element.querySelector('app-delete-selected-button [role="status"]')!.textContent!.trim();
		}

		async function clickDelete() {
			deleteButton()!.click();
			await fixture.whenStable();
		}

		/** Clicks "Excluir <N>" when it has to read the list first: `whenStable()` would wait on the read. */
		function startPreparation() {
			deleteButton()!.click();
			fixture.detectChanges();
		}

		/** The pages asked to read the whole list; unlike the list itself, the read is not sorted. */
		function reads(): TestRequest[] {
			TestBed.tick();
			return httpTesting.match((req) => req.method === 'GET' && req.url === baseUrl && !req.params.has('orderBy'));
		}

		function expectRead(): TestRequest {
			const requests = reads();
			expect(requests).toHaveLength(1);
			return requests[0];
		}

		/** Answers every page of the read with `ids`; returns what was asked. */
		async function answerRead(ids: string[], total = ids.length) {
			const pageOf = (number: number) =>
				page(
					ids.slice((number - 1) * 100, number * 100).map((id) => buildTransaction({ id })),
					total,
				);
			const first = expectRead();
			const questions = [asked(first)];
			first.flush(pageOf(1));
			if (total > 100) {
				for (const request of reads()) {
					questions.push(asked(request));
					request.flush(pageOf(Number(request.request.params.get('page'))));
				}
			}
			await fixture.whenStable();
			return questions;
		}

		/** What the page gave the confirmation it opened last. */
		function confirmation(): DeleteSelectedDialogData {
			expect(dialog.open).toHaveBeenLastCalledWith(DeleteSelectedDialog, { data: expect.anything() });
			return dialog.open.mock.lastCall![1].data;
		}

		function expectNoConfirmation() {
			expect(dialog.open).not.toHaveBeenCalledWith(DeleteSelectedDialog, expect.anything());
		}

		/** Clicks "Excluir" in the confirmation, which closes once the API accepts. */
		function confirm(): TestRequest {
			confirmation()
				.delete()
				.subscribe({ next: () => closed.next(true), error: () => undefined });
			return httpTesting.expectOne((req) => req.method === 'POST' && req.url === batchUrl);
		}

		function expectNoDeletion() {
			httpTesting.expectNone((req) => req.url === batchUrl);
		}

		/** The ids sent, in no particular order. */
		function sent(req: TestRequest): string[] {
			return [...(req.request.body as { ids: string[] }).ids].sort();
		}

		async function reloadWith(rows: Transaction[], total = rows.length) {
			headerButton('Recarregar')!.click();
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			expectList().flush(page(rows, total));
			await fixture.whenStable();
		}

		function fail(req: TestRequest) {
			req.error(new ProgressEvent('error'));
		}

		describe('the button (scenario 24)', () => {
			beforeEach(() => open());

			it('should not be there without a selection, and leave the header as it was', () => {
				expect(deleteButton()).toBeNull();
			});

			it('should come first in the header with how many are selected, and go with them', async () => {
				await check(feiraLabel, paoLabel, pagamentoLabel);

				expect(element.querySelector('app-page-header .actions > *')!.tagName).toBe('APP-DELETE-SELECTED-BUTTON');
				expect(deleteLabel()).toBe('Excluir 3');
				expect(deleteButton()!.getAttribute('aria-label')).toBe('Excluir 3 selecionadas');

				await check(feiraLabel, paoLabel, pagamentoLabel);
				expect(deleteButton()).toBeNull();
			});

			it('should be disabled while the list is loaded again (FR-036)', async () => {
				await check(feiraLabel);

				headerButton('Recarregar')!.click();
				fixture.detectChanges();
				expect(disabled()).toBe(true);

				expectCategories().flush(page([mercado, salario]));
				expectAccounts().flush(page([corrente, poupanca]));
				expectList().flush(page(loadedRows, 120));
				await fixture.whenStable();
				expect(disabled()).toBe(false);
			});

			it.each(['the list', 'the categories', 'the accounts'])(
				'should not be there, nor the counter, while %s failed to load (FR-036)',
				async (failed) => {
					await check(feiraLabel);
					const answer = (request: TestRequest, name: string, body: PagedList<unknown>) =>
						name === failed ? fail(request) : request.flush(body);

					headerButton('Recarregar')!.click();
					answer(expectCategories(), 'the categories', page([mercado, salario]));
					answer(expectAccounts(), 'the accounts', page([corrente, poupanca]));
					answer(expectList(), 'the list', page(loadedRows, 120));
					await fixture.whenStable();

					expect(deleteButton()).toBeNull();
					expect(counter()).toBe('');

					// Loading again after the failure, there is still no value to show the rows with.
					headerButton('Recarregar')!.click();
					const categories = expectCategories();
					const accounts = expectAccounts();
					const list = expectList();
					fixture.detectChanges();
					expect(deleteButton()).toBeNull();

					categories.flush(page([mercado, salario]));
					accounts.flush(page([corrente, poupanca]));
					list.flush(page(loadedRows, 120));
					await fixture.whenStable();
				},
			);
		});

		describe('confirming', () => {
			beforeEach(async () => {
				await open();
				await check(feiraLabel, paoLabel, pagamentoLabel);
				await clickDelete();
			});

			it('should ask to confirm, without reading the list nor deleting anything (FR-040)', () => {
				expect(confirmation()).toEqual({ count: 3, clickedCount: 3, delete: expect.any(Function) });
				expectNoListRequest();
				expectNoDeletion();
			});

			it('should delete the 3, say so, clear the selection and reload (scenario 25, SC-012)', async () => {
				const req = confirm();
				expect(req.request.body).toEqual({ ids: loadedIds });
				req.flush({ deleted: 3 });

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('3 transações excluídas.', undefined, {
					duration: 3000,
				});
				await flushList([]);
				await reloadWith([buildTransaction({ id: 't0' })], 117);
				expect(counter()).toBe('117 transações');
				expect(deleteButton()).toBeNull();
				expectNoDeletion();
			});

			it.each<'' | undefined>(['', undefined])(
				'should delete nothing and keep the selection when closed with %o (scenario 26)',
				async (result) => {
					closed.next(result);
					await fixture.whenStable();

					expectNoDeletion();
					expectNoListRequest();
					expect(deleteLabel()).toBe('Excluir 3');
					expect(snackBar.open).not.toHaveBeenCalled();
				},
			);

			it.each([
				[2, '2 transações excluídas.'],
				[1, '1 transação excluída.'],
				[1500, '1.500 transações excluídas.'],
				[0, 'As transações selecionadas já não existiam.'],
			])(
				'should tell the %i the API deleted, clearing the selection and reloading (scenario 29)',
				async (deleted, message) => {
					confirm().flush({ deleted });

					expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(message, undefined, { duration: 3000 });
					await flushList(loadedRows);
					expect(deleteButton()).toBeNull();
					expect(rowCheckboxes().every((box) => !box.checked)).toBe(true);
				},
			);

			it.each([
				[
					'the API detail',
					(req: TestRequest) => req.flush({ detail: 'Pedido recusado.' }, { status: 400, statusText: 'Bad Request' }),
					'Pedido recusado.',
				],
				['a fallback message', fail, 'Não foi possível excluir as transações.'],
			])(
				'should show %s and keep the selection and the list when the deletion fails (scenario 30)',
				async (_, refuse, message) => {
					refuse(confirm());
					await fixture.whenStable();

					expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(message, 'Fechar', { duration: 5000 });
					expectNoListRequest();
					expect(deleteLabel()).toBe('Excluir 3');
				},
			);

			it('should send the same ids when confirmed again, and reload once when it works (FR-043, SC-014)', async () => {
				fail(confirm());

				const again = confirm();
				expect(again.request.body).toEqual({ ids: loadedIds });
				expect(reads()).toHaveLength(0);
				again.flush({ deleted: 3 });

				await flushList([]);
				expectNoListRequest();
			});

			it.each<'' | undefined>(['', undefined])(
				'should reload when closed with %o after a failure, keeping what comes back selected (scenario 30)',
				async (result) => {
					fail(confirm());

					closed.next(result);
					await flushList([feira, pagamento]);

					expect(deleteLabel()).toBe('Excluir 2');
				},
			);

			it('should reload when the request fails after "Voltar" closed the dialog on this page (FR-043)', async () => {
				const req = confirm();
				closed.next(undefined);
				expectNoListRequest();

				fail(req);

				await flushList([feira, pagamento]);
				expect(deleteLabel()).toBe('Excluir 2');
			});

			it('should only show the message when the page is left with the request under way', () => {
				const req = confirm();
				fixture.destroy();

				req.flush({ deleted: 3 });

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('3 transações excluídas.', undefined, {
					duration: 3000,
				});
				expectNoListRequest();
			});

			it('should tell the open page, once, when the deletion is accepted after leaving (FR-048)', () => {
				const landed = vi.fn<() => void>();
				TestBed.inject(LateChanges).landed.subscribe(landed);
				const req = confirm();
				fixture.destroy();
				expect(landed).not.toHaveBeenCalled();

				req.flush({ deleted: 3 });

				expect(landed).toHaveBeenCalledOnce();
			});

			it('should only show the error when the request fails after the page was left', () => {
				const req = confirm();
				closed.next(undefined);
				fixture.destroy();

				fail(req);

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('Não foi possível excluir as transações.', 'Fechar', {
					duration: 5000,
				});
				expectNoListRequest();
			});
		});

		describe('all of the list', () => {
			/** 120: the 3 loaded and 117 that are not. */
			const rest = otherIds(117);
			const whole = [...loadedIds, ...rest];

			beforeEach(async () => {
				await open();
				await selectAll();
			});

			it('should read the list, without taking another click, and then ask to confirm (FR-039)', async () => {
				expect(progress()).toBe('');

				startPreparation();
				deleteButton()!.click();

				expect(progress()).toBe('Carregando as transações selecionadas…');
				expect(disabled()).toBe(true);
				expectNoConfirmation();
				expectNoDeletion();
				const questions = await answerRead(whole);
				// ⌈120 / 100⌉ questions (SC-012).
				expect(questions).toEqual(['page=1&pageSize=100', 'page=2&pageSize=100']);
				expect(confirmation()).toEqual({ count: 120, clickedCount: 120, delete: expect.any(Function) });
				expect(progress()).toBe('');
				expect(dialog.open).toHaveBeenCalledOnce();
			});

			it('should delete all but the unselected one, loaded or not (scenario 27, FR-037)', async () => {
				await check(paoLabel);
				expect(deleteLabel()).toBe('Excluir 119');

				startPreparation();
				await answerRead(whole);

				expect(confirmation().count).toBe(119);
				const req = confirm();
				expect(sent(req)).toEqual([FEIRA_ID, PAGAMENTO_ID, ...rest].sort());
				req.flush({ deleted: 119 });
				await flushList([pao]);
				expect(counter()).toBe('1 transação');
				expect(deleteButton()).toBeNull();
			});

			it('should send a selected loaded one the read missed, each id once, and never an unselected one', async () => {
				await check(paoLabel);

				startPreparation();
				// Neither Feira (selected) nor the unnamed one (unselected) comes, and `t0` comes twice.
				await answerRead([PAGAMENTO_ID, 't0', 't0', 't1'], 4);

				const req = confirm();
				expect(req.request.body.ids).toHaveLength(4);
				expect(sent(req)).toEqual([FEIRA_ID, PAGAMENTO_ID, 't0', 't1'].sort());
				req.flush({ deleted: 4 });
				await flushList([pao]);
			});

			it('should read the list with the filters in use (FR-037)', async () => {
				filters()!.filters.update((chosen) => ({ ...chosen, type: 'out' }));
				await flushList([feira, pao]);
				await reloadWith([feira, pao], 60);
				await selectAll();

				startPreparation();
				const questions = await answerRead([FEIRA_ID, PAO_ID, ...otherIds(58)]);

				expect(questions).toEqual(['type=out&page=1&pageSize=100']);
				expect(confirmation().count).toBe(60);
			});

			it('should not read the list when it is all loaded', async () => {
				await reloadWith(loadedRows);
				await check(paoLabel);

				await clickDelete();

				expect(reads()).toHaveLength(0);
				const req = confirm();
				expect(req.request.body).toEqual({ ids: [FEIRA_ID, PAGAMENTO_ID] });
				req.flush({ deleted: 2 });
				await flushList([pao]);
			});

			it('should not open the dialog and keep the selection when the read fails (scenario 31)', async () => {
				startPreparation();
				const first = expectRead();
				first.flush(page([buildTransaction({ id: 't0' })], 120));
				fail(expectRead());
				await fixture.whenStable();

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
					'Não foi possível carregar as transações selecionadas.',
					'Fechar',
					{ duration: 5000 },
				);
				expectNoConfirmation();
				expectNoListRequest();
				expect(deleteLabel()).toBe('Excluir 120');
				expect(disabled()).toBe(false);
				expect(progress()).toBe('');
			});

			it('should tell the dialog the count of the button when the list changed (scenario 32)', async () => {
				await check(paoLabel);

				startPreparation();
				await answerRead([...whole, ...Array.from({ length: 41 }, (_, i) => `new${i}`)]);

				expect(confirmation()).toEqual({ count: 160, clickedCount: 119, delete: expect.any(Function) });
			});

			it('should keep out an unselected one edited to beyond the loaded rows (scenario 33)', async () => {
				await check(paoLabel);
				const older = { ...pao, date: '2020-01-01' };
				dialogReturns({ ...older });
				rowButton(1, 'Editar').click();
				httpTesting.expectOne(`${baseUrl}/${pao.id}`).flush(older);
				expectList().flush(page([feira, pagamento], 120));
				await fixture.whenStable();
				dialog.open.mockReturnValue({ afterClosed: () => closed });
				expect(deleteLabel()).toBe('Excluir 119');

				startPreparation();
				await answerRead(whole);

				const req = confirm();
				expect(sent(req)).toEqual([FEIRA_ID, PAGAMENTO_ID, ...rest].sort());
				req.flush({ deleted: 119 });
				await flushList([older]);
			});

			it('should keep the unselected ones out after giving up and asking again (SC-014)', async () => {
				await check(paoLabel);
				await reloadWith([feira, pagamento], 120);
				startPreparation();
				await answerRead(whole);
				closed.next('');
				await fixture.whenStable();
				expect(deleteLabel()).toBe('Excluir 119');

				startPreparation();
				await answerRead(whole);

				const req = confirm();
				expect(sent(req)).toEqual([FEIRA_ID, PAGAMENTO_ID, ...rest].sort());
				req.flush({ deleted: 119 });
				await flushList([pao]);
			});

			it('should forget an unselected one that is gone from the whole list, and count right', async () => {
				await check(paoLabel);
				await reloadWith([feira, pagamento], 119);
				expect(deleteLabel()).toBe('Excluir 118');

				startPreparation();
				await answerRead([FEIRA_ID, PAGAMENTO_ID, ...rest]);
				expect(confirmation()).toEqual({ count: 119, clickedCount: 118, delete: expect.any(Function) });
				closed.next('');
				await fixture.whenStable();

				expect(deleteLabel()).toBe('Excluir 119');
			});

			it('should keep an unselected one when the read may have missed rows', async () => {
				await check(paoLabel);
				await reloadWith([feira, pagamento], 120);

				startPreparation();
				// 119 of 120: not the whole list.
				await answerRead([FEIRA_ID, PAGAMENTO_ID, ...rest], 120);
				closed.next('');
				await fixture.whenStable();

				expect(deleteLabel()).toBe('Excluir 119');
			});

			it('should say there is none left, clear the selection, reload and focus "Recarregar" (FR-039)', async () => {
				await check(feiraLabel, paoLabel, pagamentoLabel);

				startPreparation();
				// The read brings only the loaded rows, all unselected.
				expectRead().flush(page(loadedRows, 3));
				TestBed.tick();

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
					'As transações selecionadas já não estão na lista.',
					'Fechar',
					{ duration: 5000 },
				);
				expectNoConfirmation();
				expectNoDeletion();
				expect(document.activeElement).toBe(headerButton('Recarregar'));
				await flushList(loadedRows);
				expect(deleteButton()).toBeNull();
			});
		});

		it('should treat a click with nothing to delete as none left, without a dialog nor a deletion', async () => {
			await open();

			// The button isn't there without a selection, so the event is raised by hand.
			const component: DeleteSelectedButton = fixture.debugElement.query(
				By.directive(DeleteSelectedButton),
			).componentInstance;
			component.deleteSelected.emit();

			expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
				'As transações selecionadas já não estão na lista.',
				'Fechar',
				{ duration: 5000 },
			);
			expectNoConfirmation();
			expectNoDeletion();
			await flushList(loadedRows);
		});

		describe('the limit (FR-038)', () => {
			it('should not delete more than 2.000, until unselecting down to it (scenario 28)', async () => {
				await open(loadedRows, 2001);
				await selectAll();

				expect(disabled()).toBe(true);
				expect(element.querySelector('app-page-header')!.textContent).toContain('Selecione até 2.000 para excluir.');
				deleteButton()!.click();
				expect(reads()).toHaveLength(0);
				expectNoConfirmation();

				await check(paoLabel);
				expect(deleteLabel()).toBe('Excluir 2.000');
				expect(disabled()).toBe(false);
			});

			it('should not open the dialog when only the read passes 2.000, keeping the selection', async () => {
				await open(loadedRows, 2000);
				await selectAll();

				startPreparation();
				await answerRead([...loadedIds, ...otherIds(1998)]);

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('Selecione até 2.000 para excluir.', 'Fechar', {
					duration: 5000,
				});
				expectNoConfirmation();
				expectNoListRequest();
				expect(deleteLabel()).toBe('Excluir 2.000');
			});

			it('should delete 2.000', async () => {
				await open(loadedRows, 2000);
				await selectAll();

				startPreparation();
				await answerRead([...loadedIds, ...otherIds(1997)]);

				expect(confirmation().count).toBe(2000);
				const req = confirm();
				expect(req.request.body.ids).toHaveLength(2000);
				req.flush({ deleted: 2000 });
				await flushList([]);
			});
		});

		describe('cancelling the read (FR-039)', () => {
			const noContent = { status: 204, statusText: 'No Content' };

			beforeEach(async () => {
				await open();
				await selectAll();
			});

			function expectCancelled(read: TestRequest) {
				TestBed.tick();
				expect(read.cancelled).toBe(true);
				fixture.detectChanges();
				expect(progress()).toBe('');
				expectNoConfirmation();
				expectNoDeletion();
			}

			/** Answers what the cancelling action asked for, and what follows from the answers. */
			async function answerPending() {
				for (let round = 0; round < 2; round++) {
					TestBed.tick();
					for (const request of httpTesting.match(() => true).filter((req) => !req.cancelled)) {
						const { method, url } = request.request;
						if (method === 'DELETE') request.flush(null, noContent);
						else if (method === 'POST') request.flush(feira);
						else if (url === categoriesUrl) request.flush(page([mercado, salario]));
						else if (url === accountsUrl) request.flush(page([corrente, poupanca]));
						else request.flush(page(loadedRows, 120));
					}
				}
				await fixture.whenStable();
			}

			it.each<[string, () => void]>([
				['a row is unselected', () => rowCheckbox(feiraLabel).click()],
				['all are unselected', () => headerCheckbox().click()],
				['a filter changes', () => filters()!.filters.update((chosen) => ({ ...chosen, type: 'out' }))],
				['the sort changes', () => sortBy('Valor')],
				['"Recarregar" is used', () => headerButton('Recarregar')!.click()],
				['a change asked for in another page ends (FR-048)', () => TestBed.inject(LateChanges).notify()],
				[
					'"Importar" is used',
					() => {
						vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
						element.querySelector<HTMLAnchorElement>('app-page-header a[href="/import"]')!.click();
					},
				],
				[
					'"Nova transação" is used',
					() => {
						dialogReturns(undefined);
						button('Nova transação').click();
					},
				],
				[
					'"Editar" of a row is used',
					() => {
						dialogReturns(undefined);
						rowButton(0, 'Editar').click();
					},
				],
				['"Excluir" of a row is used', () => rowButton(0, 'Excluir').click()],
			])('should not open the dialog when %s', async (_, act) => {
				startPreparation();
				const read = expectRead();

				act();

				expectCancelled(read);
				await answerPending();
			});

			it('should not open the dialog when "Desfazer" is used', async () => {
				rowButton(0, 'Excluir').click();
				httpTesting.expectOne(`${baseUrl}/${feira.id}`).flush(null, noContent);
				await flushList(loadedRows);
				await reloadWith(loadedRows, 120);
				startPreparation();
				const read = expectRead();

				snackBarAction.next();

				expectCancelled(read);
				await answerPending();
			});

			it('should not open the dialog when an earlier action reloads the list', async () => {
				rowButton(0, 'Excluir').click();
				const deletion = httpTesting.expectOne(`${baseUrl}/${feira.id}`);
				startPreparation();
				const read = expectRead();

				deletion.flush(null, noContent);

				expectCancelled(read);
				await answerPending();
			});

			it('should not open the dialog when the page is left', () => {
				startPreparation();
				const read = expectRead();

				fixture.destroy();

				expect(read.cancelled).toBe(true);
				expectNoConfirmation();
			});

			it('should not open the dialog when another page is asked for and is still being downloaded', async () => {
				const router = TestBed.inject(Router);
				router.resetConfig([{ path: 'accounts', loadChildren: () => new Promise<never>(() => undefined) }]);
				startPreparation();
				const read = expectRead();

				void router.navigateByUrl('/accounts');
				await new Promise((resolve) => setTimeout(resolve));

				expect(read.cancelled).toBe(true);
				expectNoConfirmation();
			});

			it('should go on while more rows are loaded by scrolling', async () => {
				const rows = otherIds(50).map((id) => buildTransaction({ id, description: id }));
				filters()!.filters.update((chosen) => ({ ...chosen, type: 'out' }));
				expectList().flush(page(rows, 120));
				await fixture.whenStable();
				await selectAll();
				startPreparation();
				const read = expectRead();

				FakeIntersectionObserver.setVisible(true);
				await settle();
				const next = expectList();
				FakeIntersectionObserver.setVisible(false);
				next.flush(page([buildTransaction({ id: 'more' })], 120));
				TestBed.tick();

				expect(read.cancelled).toBe(false);
				read.flush(page(rows, 50));
				await fixture.whenStable();
				expect(confirmation().count).toBe(51);
			});
		});

		describe('focus, with the real dialog', () => {
			async function openDialog() {
				await open(loadedRows, 120, { realDialog: true });
				await check(feiraLabel);
				deleteButton()!.focus();
				deleteButton()!.click();
				await fixture.whenStable();
			}

			function dialogButton(text: string) {
				return Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button')).find(
					(b) => b.textContent!.trim() === text,
				)!;
			}

			async function dialogGone() {
				await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
			}

			it('should go to "Recarregar" after deleting (FR-042)', async () => {
				await openDialog();

				dialogButton('Excluir').click();
				const req = httpTesting.expectOne(batchUrl);
				expect(req.request.body).toEqual({ ids: [FEIRA_ID] });
				req.flush({ deleted: 1 });
				expectList().flush(page([pao, pagamento]));
				await dialogGone();
				await fixture.whenStable();

				expect(deleteButton()).toBeNull();
				expect(document.activeElement).toBe(headerButton('Recarregar'));
			});

			it('should go back to the button when given up', async () => {
				await openDialog();

				dialogButton('Cancelar').click();
				await dialogGone();

				expect(document.activeElement).toBe(deleteButton());
				expectNoDeletion();
				expectNoListRequest();
			});
		});
	});

	describe('a change that ends after its page was left', () => {
		const input = {
			description: 'Pão',
			categoryId: MERCADO_ID,
			accountId: feira.accountId,
			value: -12.5,
			date: '2026-09-24',
		};
		const created = { status: 201, statusText: 'Created' };

		function expectPost() {
			return httpTesting.expectOne((req) => req.method === 'POST' && req.url === baseUrl);
		}

		describe('on the page left', () => {
			let landed: Mock<() => void>;

			beforeEach(async () => {
				await create({ categoryId: SALARIO_ID });
				landed = vi.fn<() => void>();
				TestBed.inject(LateChanges).landed.subscribe(landed);
				await load([pagamento]);
			});

			async function undoAfterLeaving() {
				rowButton(0, 'Excluir').click();
				httpTesting.expectOne(`${baseUrl}/${pagamento.id}`).flush(null, { status: 204, statusText: 'No Content' });
				await flushList([]);
				fixture.destroy();
				snackBarAction.next();
				return expectPost();
			}

			it('should tell the open page of an undone deletion, asking for nothing (scenario 38)', async () => {
				const request = await undoAfterLeaving();
				expect(landed).not.toHaveBeenCalled();

				request.flush({ ...pagamento, id: RESTAURADA_ID }, created);

				expect(snackBar.open).toHaveBeenLastCalledWith('Transação "Salário" restaurada.', undefined, { duration: 3000 });
				expect(landed).toHaveBeenCalledOnce();
				expectNoListRequest();
			});

			it.each([
				[400, 'Fechar', 5000],
				[500, 'Tentar de novo', 10000],
				[0, 'Tentar de novo', 10000],
			])('should only show the message when the undo fails (%i, scenario 42)', async (status, action, duration) => {
				const request = await undoAfterLeaving();

				request.error(new ProgressEvent('error'), { status, statusText: 'Error' });

				expect(snackBar.open).toHaveBeenLastCalledWith('Não foi possível restaurar a transação "Salário".', action, {
					duration,
				});
				expect(landed).not.toHaveBeenCalled();
				expectNoListRequest();
			});

			it('should tell the open page of a deletion accepted after leaving', () => {
				rowButton(0, 'Excluir').click();
				const request = httpTesting.expectOne(`${baseUrl}/${pagamento.id}`);
				fixture.destroy();

				request.flush(null, { status: 204, statusText: 'No Content' });

				expect(landed).toHaveBeenCalledOnce();
				expectNoListRequest();
			});

			it('should tell the open page of a save, and not speak of the filters left behind (FR-052)', () => {
				button('Nova transação').click();
				const { save } = dialog.open.mock.lastCall![1].data;
				save(input).subscribe();
				const request = expectPost();
				fixture.destroy();

				request.flush({ ...feira, ...input }, created);

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('Transação criada.', undefined, { duration: 3000 });
				expect(landed).toHaveBeenCalledOnce();
				expectNoListRequest();
			});
		});

		describe('on the open page', () => {
			function change() {
				TestBed.inject(LateChanges).notify();
			}

			it('should read the list, the categories and the accounts again, once (SC-018)', async () => {
				await create();
				await load([pagamento]);

				change();

				await load([feira, pagamento]);
				expect(column('description')).toEqual(['Feira', 'Salário']);
			});

			it('should keep the filters, the sort and the selection (scenario 40)', async () => {
				await create({ categoryId: MERCADO_ID });
				await load([feira]);
				sortBy('Valor');
				await flushList([feira]);
				rowCheckboxes()[0].click();
				await fixture.whenStable();
				expect(counter()).toBe('1 transação · 1 selecionada');

				change();

				const req = expectList();
				expect(asked(req)).toBe(`categoryId=${MERCADO_ID}&orderBy=value&asc=false&page=1&pageSize=100`);
				expectCategories().flush(page([mercado, salario]));
				expectAccounts().flush(page([corrente, poupanca]));
				req.flush(page([feira, { ...feira, id: RESTAURADA_ID }]));
				await fixture.whenStable();
				expect(counter()).toBe('2 transações · 1 selecionada');
				expect(rowCheckboxes()[0].checked).toBe(true);
			});

			it('should end up with the change even while the page still loads (FR-050)', async () => {
				await create();
				const stale = expectList();
				const categories = expectCategories();
				const accounts = expectAccounts();

				change();
				change();

				expect(stale.cancelled).toBe(true);
				const list = expectList();
				categories.flush(page([mercado]));
				accounts.flush(page([corrente]));
				await settle();
				list.flush(page([feira, pagamento]));
				expectCategories().flush(page([mercado, salario]));
				expectAccounts().flush(page([corrente, poupanca]));
				await fixture.whenStable();
				expect(column('category')).toEqual(['Mercado', 'Salário']);
				expectNoListRequest();
			});
		});
	});

	describe('the address', () => {
		it('should open at the start and drop `page` and `pageSize` from the address, keeping the filters (scenario 12)', async () => {
			await create({ categoryId: SALARIO_ID, page: '3', pageSize: '25' });

			const req = expectList();
			expect(asked(req)).toBe(`categoryId=${SALARIO_ID}&orderBy=date&asc=false&page=1&pageSize=50`);
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			req.flush(page([pagamento]));
			await settle();
			TestBed.tick();
			await settle();

			expect(TestBed.inject(Router).url).toBe(`/?categoryId=${SALARIO_ID}`);
		});

		/** Lets the router write the address. */
		async function written() {
			TestBed.tick();
			await settle();
			TestBed.tick();
			return TestBed.inject(Router).url;
		}

		/** Answers the categories, the accounts and the list, and says what the list was asked. */
		async function answer() {
			expectCategories().flush(page([mercado, salario]));
			expectAccounts().flush(page([corrente, poupanca]));
			const req = expectList();
			req.flush(page([pagamento]));
			await fixture.whenStable();
			return asked(req);
		}

		it('should open with the filters and the sort of the address, in one request (007, FR-003)', async () => {
			await create({ type: 'out', accountId: POUPANCA_ID, month: '2026-07', orderBy: 'value', asc: 'true' });

			expect(await answer()).toBe(
				`type=out&accountId=${POUPANCA_ID}&dateRef=2026-07-01&orderBy=value&asc=true&page=1&pageSize=50`,
			);
			await written();
			expectNoListRequest();
		});

		it('should drop what is invalid from the address, but a category or an account (007, FR-004)', async () => {
			await create({ type: 'x', categoryId: 'nao-e-uuid', month: 'setembro', orderBy: 'id', asc: 'true' });

			expect(await answer()).toBe('categoryId=nao-e-uuid&orderBy=date&asc=false&page=1&pageSize=50');

			expect(await written()).toBe('/?categoryId=nao-e-uuid');
		});

		it('should keep the filters and the sort in the address, but not the description (007, FR-003)', async () => {
			await create({ categoryId: SALARIO_ID });
			await answer();

			const filters = fixture.debugElement.query(By.directive(TransactionsFilters)).componentInstance.filters;
			filters.set({
				description: 'fei',
				type: 'in',
				categoryId: MERCADO_ID,
				accountId: CORRENTE_ID,
				month: new Date(2026, 8, 1),
			});
			sortBy('Descrição');

			expect(await written()).toBe(
				`/?categoryId=${MERCADO_ID}&type=in&accountId=${CORRENTE_ID}&month=2026-09&orderBy=description&asc=true`,
			);
			expectList().flush(page([]));
		});

		it('should drop every filter and ask for nothing but the list when the address loses them (007, FR-005)', async () => {
			await create({ categoryId: SALARIO_ID });
			await answer();
			rowCheckboxes()[0].click();
			await fixture.whenStable();
			expect(counter()).toContain('1 selecionada');

			await TestBed.inject(Router).navigateByUrl('/');

			const req = expectList();
			expect(asked(req)).toBe('orderBy=date&asc=false&page=1&pageSize=50');
			req.flush(page([pagamento]));
			await fixture.whenStable();
			expect(TestBed.inject(Router).url).toBe('/');
			expect(counter()).toBe('1 transação');
		});

		it.each([
			'type=in',
			'type=out',
			'orderBy=date&asc=true',
			'orderBy=description&asc=false',
			'orderBy=categoryName&asc=true',
			'orderBy=accountName&asc=true',
			'orderBy=value&asc=true',
		])('should open with "%s", ask the API for it and keep it in the address (007, FR-003)', async (params) => {
			await create(Object.fromEntries(new URLSearchParams(params)));

			expect(await answer()).toContain(params);
			expect(await written()).toBe(`/?${params}`);
		});

		it('should empty the description when the address changes, and when the menu asks for the same one (007, FR-005)', async () => {
			await create({ type: 'in' });
			await answer();
			const description = element.querySelector<HTMLInputElement>('app-transactions-filters input')!;
			async function search(text: string) {
				const { filters } = fixture.debugElement.query(By.directive(TransactionsFilters)).componentInstance;
				filters.set({ ...filters(), description: text });
				const req = expectList();
				expect(asked(req)).toContain(`description=${text}`);
				req.flush(page([]));
				await fixture.whenStable();
				expect(description.value).toBe(text);
			}

			for (const text of ['abc', 'def']) {
				await search(text);
				await TestBed.inject(Router).navigateByUrl('/');
				const req = expectList();
				expect(asked(req)).toBe('orderBy=date&asc=false&page=1&pageSize=50');
				req.flush(page([]));
				await fixture.whenStable();
				expect(description.value).toBe('');
			}

			await TestBed.inject(Router).navigateByUrl('/');
			expectNoListRequest();
		});
	});
});
