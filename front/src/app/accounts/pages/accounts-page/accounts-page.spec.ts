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
import { provideRouter, Router } from '@angular/router';
import { Observable, Subject, of } from 'rxjs';
import { Mock } from 'vitest';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { MonthField } from '../../../shared/date/components/month-field/month-field';
import {
	DeleteWithTransactionsDialog,
	DeleteWithTransactionsDialogData,
} from '../../../shared/delete-with-transactions/delete-with-transactions-dialog';
import { LateChanges } from '../../../shared/late-changes/late-changes';
import { NameColorForm } from '../../../shared/name-color-form/name-color-form';
import { FakeIntersectionObserver } from '../../../shared/paging/testing/fake-intersection-observer';
import { AccountsFilters } from '../../components/accounts-filters/accounts-filters';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { PagedList } from '../../../shared/paging/paged-list';
import { Account } from '../../../shared/accounts/account';
import { FORM_DIALOG } from '../../../shared/unsaved-changes/unsaved-changes';
import { AccountFilters } from '../../types/account-filters';
import { AccountsPage } from './accounts-page';

registerLocaleData(localePt);

describe('AccountsPage', () => {
	const baseUrl = 'accounts';
	const currentMonth = DateUtils.toApiDate(DateUtils.currentMonth());
	const corrente = buildAccount({ id: 'corrente', name: 'Conta corrente', balance: -50, canDelete: false });
	const carteira = buildAccount({ id: 'carteira', name: 'Carteira', color: '#F6BF26' });
	const poupanca = buildAccount({ id: 'poupanca', name: 'Poupança', balance: 8600 });

	let fixture: ComponentFixture<AccountsPage>;
	let element: HTMLElement;
	let httpTesting: HttpTestingController;
	let dialog: { open: ReturnType<typeof vi.fn> };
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
		fixture = TestBed.createComponent(AccountsPage);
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

	/** What a request asked for. */
	function asked(req: TestRequest) {
		return req.request.params.toString();
	}

	/** A page of the list; the total counts every page. */
	function page(accounts: Account[], total = accounts.length): PagedList<Account> {
		return { items: accounts, total };
	}

	async function flushList(accounts: Account[]) {
		expectList().flush(page(accounts));
		await fixture.whenStable();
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
		return element.querySelector<HTMLInputElement>(`tr[mat-row] input[aria-label="Selecionar ${name}"]`)!;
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

	function rowButton(row: number, label: 'Editar' | 'Excluir') {
		return element.querySelectorAll<HTMLButtonElement>(`tr[mat-row] button[aria-label="${label}"]`)[row];
	}

	function filters(): AccountsFilters | undefined {
		return fixture.debugElement.query(By.directive(AccountsFilters))?.componentInstance;
	}

	function monthField(): MonthField {
		return fixture.debugElement.query(By.directive(MonthField)).componentInstance;
	}

	function pickMonth(month: Date) {
		const datepicker: MatDatepicker<Date> = fixture.debugElement.query(By.directive(MatDatepicker)).componentInstance;
		datepicker.monthSelected.emit(month);
	}

	/** Changes some of the filters, keeping the others (the month is always set). */
	function setFilters(change: AccountFilters) {
		filters()!.filters.update((chosen) => ({ ...chosen, ...change }));
	}

	function tooltip(target: HTMLElement) {
		return fixture.debugElement
			.queryAll(By.directive(MatTooltip))
			.find((el) => el.nativeElement === target)!
			.injector.get(MatTooltip).message;
	}

	function expectNoListRequest() {
		expect(listRequests()).toHaveLength(0);
	}

	function failWithoutResponse(req: TestRequest) {
		req.error(new ProgressEvent('error'), { status: 0, statusText: '' });
	}

	/** What is read before the dialog of a deletion opens: how many transactions the row has, and where they may go. */
	function preparationRequests(id: string): TestRequest[] {
		return [
			httpTesting.expectOne(`transactions?accountId=${id}&page=1&pageSize=1`),
			httpTesting.expectOne(`${baseUrl}?orderBy=name&asc=true&page=1&pageSize=100`),
		];
	}

	function answerPreparation(id: string, count: number) {
		const [transactions, all] = preparationRequests(id);
		transactions.flush({ items: [], total: count });
		all.flush(page([corrente, carteira]));
	}

	/** What the page gave the last dialog. */
	function dialogData(): DeleteWithTransactionsDialogData {
		return dialog.open.mock.lastCall![1].data;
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
		it('should request the first 50 accounts of the current month, sorted by name, when opened', () => {
			expect(asked(expectList())).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=50`);
		});

		it('should show a spinner while loading', () => {
			const req = expectList();
			fixture.detectChanges();

			expect(spinner()).not.toBeNull();
			req.flush(page([]));
		});

		it('should be titled "Contas"', async () => {
			await flushList([corrente]);

			expect(element.querySelector('app-page-header h1')?.textContent?.trim()).toBe('Contas');
			expect(element.querySelector('app-page-header app-month-field')).toBeNull();
			expect(tooltip(headerButton('Recarregar')!)).toBe('Recarregar');
		});

		it('should list the accounts in the API order', async () => {
			await flushList([corrente, carteira, poupanca]);

			expect(column('name')).toEqual(['Conta corrente', 'Carteira', 'Poupança']);
			expect(spinner()).toBeNull();
		});

		it('should show an error and reload from the header', async () => {
			expectList().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			expect(noDataRow()).toBe('Não foi possível carregar as contas.');

			headerButton('Recarregar')!.click();
			await flushList([corrente]);

			expect(column('name')).toEqual(['Conta corrente']);
		});

		it('should keep the rows, without a spinner, while reloading from the header', async () => {
			await flushList([corrente, carteira]);

			headerButton('Recarregar')!.click();
			const req = expectList();
			fixture.detectChanges();

			// Two rows are loaded, so the reload asks for them in one page of 100 (FR-018, SC-006).
			expect(asked(req)).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=100`);
			expect(column('name')).toEqual(['Conta corrente', 'Carteira']);
			expect(spinner()).toBeNull();

			req.flush(page([corrente, carteira, poupanca]));
			await fixture.whenStable();
			expect(column('name')).toEqual(['Conta corrente', 'Carteira', 'Poupança']);
		});

		it('should show the error, as the first load does, when a reload fails (FR-018)', async () => {
			await flushList([corrente, carteira]);

			headerButton('Recarregar')!.click();
			expectList().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			expect(column('name')).toEqual([]);
			expect(noDataRow()).toBe('Não foi possível carregar as contas.');
		});

		it('should say nothing in the counter while the first batch loads or when the list fails', async () => {
			const req = expectList();
			fixture.detectChanges();
			expect(counter()).toBe('');

			req.flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();
			expect(counter()).toBe('');
		});

		it('should have no paginator, no sort menu and no button of the filters (FR-020, FR-027, FR-029)', async () => {
			await flushList([corrente]);

			expect(element.querySelector('app-list-paginator, mat-paginator')).toBeNull();
			expect(element.querySelector('[aria-haspopup="menu"]')).toBeNull();
			expect(headerButton('Exibir filtros')).toBeNull();
			expect(headerButton('Ocultar filtros')).toBeNull();
		});
	});

	describe('month', () => {
		beforeEach(() => flushList([corrente, carteira]));

		it('should be in the filters card, always in view, with the current month', () => {
			expect(element.querySelector('mat-card.filters app-accounts-filters app-month-field')).not.toBeNull();
			expect(monthField().value()).toEqual(DateUtils.currentMonth());
		});

		it('should reload from the first batch with the balances of the month picked, and link the movement to it', async () => {
			pickMonth(new Date(2026, 8, 1));

			const req = expectList();
			expect(asked(req)).toBe('dateRef=2026-09-01&orderBy=name&asc=true&page=1&pageSize=50');
			req.flush(page([corrente, carteira]));
			await fixture.whenStable();

			expect(element.querySelector('tr[mat-row] .mat-column-monthBalance a')!.getAttribute('href')).toBe(
				'/transactions?accountId=corrente&month=2026-09',
			);
		});

		it('should not reload when the month in use is picked again', () => {
			pickMonth(DateUtils.currentMonth());

			expectNoListRequest();
		});
	});

	describe('filters', () => {
		beforeEach(() => flushList([corrente, carteira]));

		it('should always be in view, without a button to show or hide them (FR-029)', () => {
			expect(filters()).toBeDefined();
			expect(element.querySelector('mat-card.filters app-accounts-filters')).not.toBeNull();
		});

		it('should reload from the first batch with the filters chosen, keeping the month', () => {
			setFilters({ name: 'corr', withTransaction: true, balanceSign: 'negative' });

			expect(asked(expectList())).toBe(
				`name=corr&withTransaction=true&balanceSign=negative&dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=50`,
			);
		});
	});

	describe('sorting', () => {
		beforeEach(() => flushList([corrente, carteira]));

		it('should invert the direction of the column in use (FR-027)', () => {
			sortBy('Nome');

			expect(asked(expectList())).toBe(`dateRef=${currentMonth}&orderBy=name&asc=false&page=1&pageSize=50`);
		});

		it.each([
			['Saldo atual', 'currentBalance'],
			['Saldo no fim do mês', 'balance'],
			['Movimento do mês', 'monthBalance'],
		])('should reload from the first batch sorted by "%s", from the largest to the smallest', (label, orderBy) => {
			sortBy(label);

			expect(asked(expectList())).toBe(`dateRef=${currentMonth}&orderBy=${orderBy}&asc=false&page=1&pageSize=50`);
		});
	});

	describe('saving', () => {
		beforeEach(() => flushList([corrente, carteira]));

		it('should create an account from the form and reload', async () => {
			dialogReturns({ name: 'Pets', color: '#123456' });
			button('Nova conta').click();

			expect(dialog.open).toHaveBeenCalledWith(NameColorForm, {
				...FORM_DIALOG,
				data: { noun: 'conta', item: undefined, save: expect.any(Function) },
			});
			const req = httpTesting.expectOne(baseUrl);
			expect(req.request.method).toBe('POST');
			expect(req.request.body).toEqual({ name: 'Pets', color: '#123456' });
			req.flush(buildAccount({ id: 'pets', name: 'Pets' }), { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenCalledWith('Conta criada.', undefined, { duration: 3000 });
			const reload = expectList();
			expect(asked(reload)).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=100`);
			reload.flush(page([corrente, carteira, buildAccount({ id: 'pets', name: 'Pets' })]));
			await fixture.whenStable();
			expect(column('name')).toContain('Pets');
		});

		it('should update the account edited and reload', async () => {
			dialogReturns({ name: 'Feira', color: corrente.color });
			rowButton(0, 'Editar').click();

			expect(dialog.open).toHaveBeenCalledWith(NameColorForm, {
				...FORM_DIALOG,
				data: { noun: 'conta', item: corrente, save: expect.any(Function) },
			});
			const req = httpTesting.expectOne(`${baseUrl}/${corrente.id}`);
			expect(req.request.method).toBe('PUT');
			expect(req.request.body).toEqual({ name: 'Feira', color: corrente.color });
			req.flush({ ...corrente, name: 'Feira' });

			expect(snackBar.open).toHaveBeenCalledWith('Conta salva.', undefined, { duration: 3000 });
			await flushList([{ ...corrente, name: 'Feira' }, carteira]);
		});

		it('should do nothing when the form is cancelled', () => {
			dialogReturns(undefined);
			button('Nova conta').click();

			expectNoListRequest();
			httpTesting.expectNone(baseUrl);
			expect(snackBar.open).not.toHaveBeenCalled();
		});

		it('should show the API error detail and not reload when saving fails', () => {
			dialogReturns({ name: '   ', color: '#43A047' });
			button('Nova conta').click();

			httpTesting
				.expectOne(baseUrl)
				.flush(
					{ status: 400, title: 'Bad Request', detail: 'O nome da conta não pode ser vazio.' },
					{ status: 400, statusText: 'Bad Request' },
				);

			expect(snackBar.open).toHaveBeenCalledWith('O nome da conta não pode ser vazio.', 'Fechar', { duration: 5000 });
			expectNoListRequest();
		});

		it('should show a fallback message when the error has no detail', () => {
			dialogReturns({ name: 'X', color: '#000000' });
			rowButton(0, 'Editar').click();

			failWithoutResponse(httpTesting.expectOne(`${baseUrl}/${corrente.id}`));

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível salvar a conta.', 'Fechar', { duration: 5000 });
		});
	});

	describe('deleting', () => {
		beforeEach(() => flushList([corrente, carteira]));

		function deleteEducacao() {
			rowButton(1, 'Excluir').click();
			const req = httpTesting.expectOne(`${baseUrl}/${carteira.id}`);
			expect(req.request.method).toBe('DELETE');
			return req;
		}

		it('should delete the account, reload and offer to undo', async () => {
			deleteEducacao().flush(null, { status: 204, statusText: 'No Content' });

			expect(snackBar.open).toHaveBeenCalledWith('Conta "Carteira" excluída.', 'Desfazer', { duration: 10000 });
			const reload = expectList();
			expect(asked(reload)).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=100`);
			reload.flush(page([corrente]));
			await fixture.whenStable();
			expect(column('name')).toEqual(['Conta corrente']);
		});

		it('should create the account again when the deletion is undone', async () => {
			deleteEducacao().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([corrente]);

			snackBarAction.next();

			const req = httpTesting.expectOne(baseUrl);
			expect(req.request.method).toBe('POST');
			expect(req.request.body).toEqual({ name: carteira.name, color: carteira.color });
			req.flush({ ...carteira, id: 'carteira-2' }, { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenCalledWith('Conta "Carteira" restaurada.', undefined, { duration: 3000 });
			await flushList([corrente, { ...carteira, id: 'carteira-2' }]);
		});

		it('should offer to restore it again, with the same data, when the API does not answer', async () => {
			deleteEducacao().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([corrente]);
			// Each message has its own action.
			const retry = new Subject<void>();
			snackBar.open.mockReturnValue({ onAction: () => retry });

			snackBarAction.next();
			const first = httpTesting.expectOne(baseUrl);
			first.error(new ProgressEvent('error'));
			expect(snackBar.open).toHaveBeenLastCalledWith('Não foi possível restaurar a conta "Carteira".', 'Tentar de novo', {
				duration: 10000,
			});

			retry.next();
			const second = httpTesting.expectOne(baseUrl);
			expect(second.request.method).toBe('POST');
			expect(second.request.body).toEqual(first.request.body);
			second.flush({ ...carteira, id: 'carteira-2' }, { status: 201, statusText: 'Created' });
			await flushList([corrente, { ...carteira, id: 'carteira-2' }]);
		});

		it('should ask what to do with the transactions when the API refuses because of them (scenario 19)', () => {
			dialogReturns(undefined);
			// The list is stale: the account gained transactions after it loaded.
			rowButton(1, 'Excluir').click();
			httpTesting
				.expectOne(`${baseUrl}/${carteira.id}`)
				.flush(
					{ status: 400, detail: 'Não é possível excluir uma conta que possui transações associadas.' },
					{ status: 400, statusText: 'Bad Request' },
				);

			answerPreparation(carteira.id, 2);

			expect(snackBar.open).not.toHaveBeenCalled();
			expect(dialog.open).toHaveBeenCalledOnce();
			expect(dialogData()).toMatchObject({ name: carteira.name, count: 2, destinations: [corrente] });
			expectNoListRequest();
		});

		it('should show a fallback message when deleting fails without a detail', () => {
			failWithoutResponse(deleteEducacao());

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível excluir a conta.', 'Fechar', {
				duration: 5000,
			});
			expectNoListRequest();
		});

		describe('when undoing fails', () => {
			async function undoDeletion() {
				deleteEducacao().flush(null, { status: 204, statusText: 'No Content' });
				await flushList([corrente]);
				snackBar.open.mockClear();

				snackBarAction.next();

				const req = httpTesting.expectOne(baseUrl);
				expect(req.request.method).toBe('POST');
				return req;
			}

			it('should show the API error detail and not reload', async () => {
				(await undoDeletion()).flush(
					{ status: 400, title: 'Bad Request', detail: 'O nome não pode ser vazio.' },
					{ status: 400, statusText: 'Bad Request' },
				);

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
					'Não foi possível restaurar a conta "Carteira". O nome não pode ser vazio.',
					'Fechar',
					{
						duration: 5000,
					},
				);
				expectNoListRequest();
			});

			it('should offer to try again on an error of the server and not reload', async () => {
				(await undoDeletion()).flush(
					{ status: 500, title: 'Internal Server Error', detail: 'Ocorreu um erro inesperado.' },
					{ status: 500, statusText: 'Internal Server Error' },
				);

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
					'Não foi possível restaurar a conta "Carteira".',
					'Tentar de novo',
					{
						duration: 10000,
					},
				);
				expectNoListRequest();
			});

			it('should offer to try again on a network error and not reload', async () => {
				failWithoutResponse(await undoDeletion());

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
					'Não foi possível restaurar a conta "Carteira".',
					'Tentar de novo',
					{
						duration: 10000,
					},
				);
				expectNoListRequest();
			});
		});
	});

	describe('deleting an account with transactions', () => {
		beforeEach(() => flushList([corrente, carteira]));

		/** The outcome of the dialog, told once it closes. */
		let closed: Subject<boolean | undefined>;

		beforeEach(() => {
			closed = new Subject();
			dialog.open.mockReturnValue({ afterClosed: () => closed, close: vi.fn() });
		});

		it('should open the dialog with the transactions of every month and the other rows (FR-028, FR-029)', () => {
			rowButton(0, 'Excluir').click();
			fixture.detectChanges();
			expect(rowButton(0, 'Excluir').querySelector('mat-progress-spinner')).not.toBeNull();
			expect(dialog.open).not.toHaveBeenCalled();

			answerPreparation(corrente.id, 1234);

			expect(dialog.open).toHaveBeenCalledExactlyOnceWith(DeleteWithTransactionsDialog, expect.anything());
			expect(dialogData()).toEqual({
				noun: 'conta',
				name: 'Conta corrente',
				count: 1234,
				destinations: [carteira],
				moveWarning: undefined,
				deleteWarning: 'O saldo desta conta deixa de existir, e os relatórios mudam, também os de meses passados.',
				delete: expect.any(Function),
			});
		});

		it('should send the choice, reload the list and focus "Recarregar" (FR-031)', async () => {
			rowButton(0, 'Excluir').click();
			answerPreparation(corrente.id, 3);

			dialogData().delete({ moveTransactionsTo: carteira.id }).subscribe();
			const req = httpTesting.expectOne((request) => request.method === 'DELETE');
			expect(req.request.urlWithParams).toBe(`${baseUrl}/${corrente.id}?moveTransactionsTo=${carteira.id}`);
			req.flush(null, { status: 204, statusText: 'No Content' });
			closed.next(true);

			expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
				`Conta excluída. Transações movidas para ${carteira.name}.`,
				undefined,
				{ duration: 3000 },
			);
			expect(document.activeElement).toBe(headerButton('Recarregar'));
			await flushList([carteira]);
			expect(column('name')).toEqual([carteira.name]);
		});

		describe('cancelled before the dialog opens (FR-028)', () => {
			/** The reads for the dialog, once cancelled, and the row back to normal. */
			function expectCancelled(reads: TestRequest[]) {
				expect(reads).toHaveLength(2);
				expect(reads.every((read) => read.cancelled)).toBe(true);
				fixture.detectChanges();
				expect(rowButton(0, 'Excluir').querySelector('mat-progress-spinner')).toBeNull();
			}

			it('should give it up on "Recarregar"', async () => {
				rowButton(0, 'Excluir').click();
				const reads = preparationRequests(corrente.id);

				headerButton('Recarregar')!.click();

				expectCancelled(reads);
				expect(dialog.open).not.toHaveBeenCalled();
				await flushList([corrente, carteira]);
			});

			it('should give it up when a change asked for in another page reloads the list (002 FR-048)', async () => {
				rowButton(0, 'Excluir').click();
				const reads = preparationRequests(corrente.id);

				TestBed.inject(LateChanges).notify();

				expectCancelled(reads);
				expect(dialog.open).not.toHaveBeenCalled();
				await flushList([corrente, carteira]);
			});

			it('should give it up when a row restored by an earlier "Desfazer" reloads the list', async () => {
				rowButton(1, 'Excluir').click();
				httpTesting.expectOne(`${baseUrl}/${carteira.id}`).flush(null, { status: 204, statusText: 'No Content' });
				await flushList([corrente]);
				snackBarAction.next();
				const restoration = httpTesting.expectOne({ method: 'POST', url: baseUrl });
				rowButton(0, 'Excluir').click();
				const reads = preparationRequests(corrente.id);

				restoration.flush(carteira, { status: 201, statusText: 'Created' });

				expectCancelled(reads);
				expect(dialog.open).not.toHaveBeenCalled();
				await flushList([corrente, carteira]);
			});

			it.each([
				['"Nova conta"', () => button('Nova conta').click()],
				['"Editar"', () => rowButton(1, 'Editar').click()],
			])('should give it up on %s, whose form opens alone', (_, act) => {
				rowButton(0, 'Excluir').click();
				const reads = preparationRequests(corrente.id);

				act();

				expectCancelled(reads);
				expect(dialog.open).toHaveBeenCalledOnce();
				expect(dialog.open).not.toHaveBeenCalledWith(DeleteWithTransactionsDialog, expect.anything());
			});
		});
	});

	describe('deleting, while in progress', () => {
		const pets = buildAccount({ id: 'pets', name: 'Pets', canDelete: true });
		const noContent = { status: 204, statusText: 'No Content' };

		beforeEach(() => flushList([corrente, carteira, pets]));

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

		it('should not send another DELETE when "Excluir" is clicked again before the response', async () => {
			rowButton(1, 'Excluir').click();
			fixture.detectChanges();
			rowButton(1, 'Excluir').click();

			const requests = deleteRequests(carteira.id);
			expect(requests).toHaveLength(1);

			requests[0].flush(null, noContent);
			await flushList([corrente, pets]);
		});

		it('should not send another DELETE after the deletion is accepted and before the list reloads', async () => {
			rowButton(1, 'Excluir').click();
			deleteRequests(carteira.id)[0].flush(null, noContent);
			const reload = expectList();
			fixture.detectChanges();

			rowButton(1, 'Excluir').click();

			expect(deleteRequests(carteira.id)).toHaveLength(0);
			expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('Conta "Carteira" excluída.', 'Desfazer', { duration: 10000 });
			reload.flush(page([corrente, pets]));
			await fixture.whenStable();
			expect(column('name')).toEqual(['Conta corrente', 'Pets']);
		});

		it('should disable "Excluir" and show a spinner in the row while it is being deleted', async () => {
			rowButton(1, 'Excluir').click();
			const request = deleteRequests(carteira.id)[0];
			fixture.detectChanges();

			expect(isDisabled(rowButton(1, 'Excluir'))).toBe(true);
			expect(rowSpinner(1)).not.toBeNull();

			request.flush(null, noContent);
			await flushList([corrente, pets]);
		});

		it('should keep "Excluir" of the other rows enabled, without a spinner, while a row is being deleted', async () => {
			rowButton(1, 'Excluir').click();
			const carteiraRequest = deleteRequests(carteira.id)[0];
			fixture.detectChanges();

			expect(isDisabled(rowButton(2, 'Excluir'))).toBe(false);
			expect(rowSpinner(2)).toBeNull();

			rowButton(2, 'Excluir').click();
			const petsRequests = deleteRequests(pets.id);
			expect(petsRequests).toHaveLength(1);

			carteiraRequest.flush(null, noContent);
			petsRequests[0].flush({ status: 500, detail: 'Recusada.' }, { status: 500, statusText: 'Server Error' });
			await flushList([corrente, pets]);
		});

		it('should enable "Excluir" again when the deletion is refused', async () => {
			rowButton(1, 'Excluir').click();
			deleteRequests(carteira.id)[0].flush(
				{ status: 500, detail: 'Ocorreu um erro interno.' },
				{ status: 500, statusText: 'Server Error' },
			);
			await fixture.whenStable();

			expect(isDisabled(rowButton(1, 'Excluir'))).toBe(false);
			expect(rowSpinner(1)).toBeNull();

			rowButton(1, 'Excluir').click();
			const again = deleteRequests(carteira.id);
			expect(again).toHaveLength(1);
			again[0].flush(null, noContent);
			await flushList([corrente, pets]);
		});

		it('should disable "Editar" while the row is being deleted', async () => {
			dialogReturns(undefined);
			rowButton(1, 'Excluir').click();
			const request = deleteRequests(carteira.id)[0];
			fixture.detectChanges();

			expect(isDisabled(rowButton(1, 'Editar'))).toBe(true);
			rowButton(1, 'Editar').click();
			expect(dialog.open).not.toHaveBeenCalled();

			request.flush(null, noContent);
			const reload = expectList();
			fixture.detectChanges();

			expect(isDisabled(rowButton(1, 'Editar'))).toBe(true);
			rowButton(1, 'Editar').click();
			expect(dialog.open).not.toHaveBeenCalled();
			expect(isDisabled(rowButton(2, 'Editar'))).toBe(false);

			reload.flush(page([corrente, pets]));
			await fixture.whenStable();
		});

		describe('restoring', () => {
			async function undoDeletion() {
				rowButton(1, 'Excluir').click();
				deleteRequests(carteira.id)[0].flush(null, noContent);
				await flushList([corrente, pets]);
				expect(progressBar()).toBeNull();

				snackBarAction.next();
				return httpTesting.expectOne((req) => req.method === 'POST' && req.url === baseUrl);
			}

			it('should show that the restoration is in progress', async () => {
				const request = await undoDeletion();
				fixture.detectChanges();

				expect(progressBar()).not.toBeNull();
				expect(progressBar()!.getAttribute('aria-label')).toBe('Restaurando a conta');

				request.flush({ ...carteira, id: 'carteira-2' }, { status: 201, statusText: 'Created' });
				await flushList([corrente, { ...carteira, id: 'carteira-2' }, pets]);
			});

			it('should hide the progress once the restoration is accepted', async () => {
				const request = await undoDeletion();

				request.flush({ ...carteira, id: 'carteira-2' }, { status: 201, statusText: 'Created' });
				const reload = expectList();
				fixture.detectChanges();
				expect(progressBar()).toBeNull();

				reload.flush(page([corrente, { ...carteira, id: 'carteira-2' }, pets]));
				await fixture.whenStable();
				expect(column('name')).toEqual(['Conta corrente', 'Carteira', 'Pets']);
			});

			it('should hide the progress once the restoration is refused', async () => {
				const request = await undoDeletion();

				request.flush({ status: 500, detail: 'Ocorreu um erro inesperado.' }, { status: 500, statusText: 'Error' });
				await fixture.whenStable();

				expect(progressBar()).toBeNull();
				expectNoListRequest();
			});
		});

		describe('when the list is already loading', () => {
			it('should replace the reload under way when another deletion is accepted', async () => {
				rowButton(1, 'Excluir').click();
				deleteRequests(carteira.id)[0].flush(null, noContent);
				const firstReload = expectList();

				rowButton(2, 'Excluir').click();
				deleteRequests(pets.id)[0].flush(null, noContent);

				// The first answer would come from before the API saw Pets go, so it is dropped.
				const secondReload = expectList();
				fixture.detectChanges();

				expect(firstReload.cancelled).toBe(true);
				expect(secondReload).not.toBe(firstReload);
				expect(column('name')).toEqual(['Conta corrente', 'Carteira', 'Pets']);
				expect(isDisabled(rowButton(1, 'Excluir'))).toBe(true);
				rowButton(1, 'Excluir').click();
				expect(deleteRequests(carteira.id)).toHaveLength(0);

				secondReload.flush(page([corrente]));
				await fixture.whenStable();
				expect(column('name')).toEqual(['Conta corrente']);
				expectNoListRequest();
			});

			it('should ask for the first batch once when a deletion is accepted while the filters load the list', async () => {
				rowButton(1, 'Excluir').click();
				const request = deleteRequests(carteira.id)[0];
				setFilters({ name: 'e' });
				const filtered = expectList();
				expect(filtered.request.params.get('name')).toBe('e');

				request.flush(null, noContent);
				await settle();
				const reload = expectList();
				expect(filtered.cancelled).toBe(true);
				expect(asked(reload)).toBe(`name=e&dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=50`);

				reload.flush(page([pets]));
				await fixture.whenStable();
				expect(column('name')).toEqual(['Pets']);
				expectNoListRequest();
			});
		});
	});

	describe('the end of the rows', () => {
		/** `count` accounts, `c0`, `c1`... */
		function accounts(count: number, from = 0) {
			return Array.from({ length: count }, (_, i) => buildAccount({ id: `c${from + i}`, name: `Conta ${from + i}` }));
		}

		beforeEach(async () => {
			expectList().flush(page(accounts(50), 120));
			await fixture.whenStable();
		});

		it('should show the 50 first rows and the total of the list (scenario 1)', () => {
			expect(column('name')).toHaveLength(50);
			expect(counter()).toBe('120 contas');
			expectNoListRequest();
		});

		it('should ask for the next 50 once the end of the rows is in view, and add them (scenario 2)', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();

			const req = expectList();
			expect(asked(req)).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=2&pageSize=50`);
			FakeIntersectionObserver.setVisible(false);
			req.flush(page(accounts(50, 50), 120));
			await fixture.whenStable();

			expect(column('name')).toHaveLength(100);
			expectNoListRequest();
		});

		it('should stop asking after the last row', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();
			expectList().flush(page(accounts(50, 50), 120));
			await settle();
			expectList().flush(page(accounts(20, 100), 120));
			await settle();

			expect(column('name')).toHaveLength(120);
			expectNoListRequest();
		});

		it('should keep the rows and offer to try again when the next batch fails (scenario 3)', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();
			expectList().flush(null, { status: 500, statusText: 'Server Error' });
			await settle();
			fixture.detectChanges();

			expect(column('name')).toHaveLength(50);
			expect(element.textContent).toContain('Não foi possível carregar mais contas.');
			expectNoListRequest();

			button('Tentar de novo').click();
			const retry = expectList();
			expect(asked(retry)).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=2&pageSize=50`);
			FakeIntersectionObserver.setVisible(false);
			retry.flush(page(accounts(50, 50), 120));
			await fixture.whenStable();
			expect(column('name')).toHaveLength(100);
		});

		it('should reload as many rows as are loaded, in pages of 100, when saving (scenario 5)', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();
			FakeIntersectionObserver.setVisible(false);
			expectList().flush(page(accounts(50, 50), 120));
			await fixture.whenStable();

			headerButton('Recarregar')!.click();
			const reload = listRequests();

			expect(reload.map(asked)).toEqual([`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=100`]);
			reload[0].flush(page(accounts(100), 120));
			await fixture.whenStable();
			expect(column('name')).toHaveLength(100);
			expect(counter()).toBe('120 contas');
		});
	});

	describe('the counter', () => {
		it('should say how many accounts the list has, in the singular too (FR-021)', async () => {
			await flushList([corrente, carteira]);
			expect(counter()).toBe('2 contas');

			headerButton('Recarregar')!.click();
			expectList().flush(page([corrente]));
			await fixture.whenStable();
			expect(counter()).toBe('1 conta');
		});

		it('should keep the total while a reload loads', async () => {
			await flushList([corrente, carteira]);

			headerButton('Recarregar')!.click();
			const reload = expectList();
			fixture.detectChanges();

			expect(counter()).toBe('2 contas');
			reload.flush(page([corrente, carteira]));
		});
	});

	describe('selecting', () => {
		beforeEach(() => flushList([corrente, carteira, poupanca]));

		it('should select a row with its checkbox, named after the account, and count it (scenario 7)', async () => {
			rowCheckbox('Carteira').click();
			await fixture.whenStable();

			expect(rowCheckbox('Carteira').checked).toBe(true);
			expect(counter()).toBe('3 contas · 1 selecionada');
			expect(headerCheckbox().indeterminate).toBe(true);
			expectNoListRequest();
		});

		it('should select the loaded rows, then all of the list, then none, without asking the API (scenarios 8 to 10)', async () => {
			headerButton('Recarregar')!.click();
			expectList().flush(page([corrente, carteira, poupanca], 60));
			await fixture.whenStable();

			headerCheckbox().click();
			await fixture.whenStable();
			expect(counter()).toBe('60 contas · 3 selecionadas');
			expect(headerCheckbox().indeterminate).toBe(true);

			headerCheckbox().click();
			await fixture.whenStable();
			expect(counter()).toBe('60 contas · 60 selecionadas');
			expect(headerCheckbox().checked).toBe(true);

			headerCheckbox().click();
			await fixture.whenStable();
			expect(counter()).toBe('60 contas');
			expectNoListRequest();
		});

		it('should select the whole list at once when it is all loaded (scenario 11)', async () => {
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar todas as 3');

			headerCheckbox().click();
			await fixture.whenStable();

			expect(counter()).toBe('3 contas · 3 selecionadas');
			expect(headerCheckbox().checked).toBe(true);
		});

		it('should clear the selection when a filter changes (FR-025)', async () => {
			rowCheckbox('Conta corrente').click();
			await fixture.whenStable();

			setFilters({ name: 'corr' });
			expectList().flush(page([corrente]));
			await fixture.whenStable();

			expect(counter()).toBe('1 conta');
			expect(rowCheckbox('Conta corrente').checked).toBe(false);
		});

		it('should clear the selection when the sort changes (FR-025)', async () => {
			rowCheckbox('Conta corrente').click();
			await fixture.whenStable();

			sortBy('Saldo atual');
			expectList().flush(page([poupanca, carteira, corrente]));
			await fixture.whenStable();

			expect(counter()).toBe('3 contas');
			expect(rowCheckboxes().every((box) => !box.checked)).toBe(true);
		});

		it('should clear the selection when the month changes (FR-019)', async () => {
			rowCheckbox('Conta corrente').click();
			await fixture.whenStable();
			expect(counter()).toBe('3 contas · 1 selecionada');

			pickMonth(new Date(2026, 8, 1));
			const req = expectList();
			expect(asked(req)).toBe('dateRef=2026-09-01&orderBy=name&asc=true&page=1&pageSize=50');
			req.flush(page([corrente, carteira, poupanca]));
			await fixture.whenStable();

			expect(counter()).toBe('3 contas');
			expect(rowCheckboxes().every((box) => !box.checked)).toBe(true);
		});

		it('should keep the selected rows that come back when the list reloads, and drop the others (FR-025)', async () => {
			rowCheckbox('Conta corrente').click();
			rowCheckbox('Carteira').click();
			await fixture.whenStable();

			headerButton('Recarregar')!.click();
			expectList().flush(page([corrente, poupanca]));
			await fixture.whenStable();

			expect(counter()).toBe('2 contas · 1 selecionada');
			expect(rowCheckbox('Conta corrente').checked).toBe(true);
			expect(rowCheckbox('Poupança').checked).toBe(false);
		});

		it('should keep the selection after deleting another account', async () => {
			rowCheckbox('Conta corrente').click();
			await fixture.whenStable();

			rowButton(1, 'Excluir').click();
			httpTesting.expectOne(`${baseUrl}/${carteira.id}`).flush(null, { status: 204, statusText: 'No Content' });
			expectList().flush(page([corrente, poupanca]));
			await fixture.whenStable();

			expect(counter()).toBe('2 contas · 1 selecionada');
			expect(rowCheckbox('Conta corrente').checked).toBe(true);
		});

		describe('what a reload does not bring', () => {
			async function reloadWith(accounts: Account[], total = accounts.length) {
				headerButton('Recarregar')!.click();
				expectList().flush(page(accounts, total));
				await fixture.whenStable();
			}

			/** All of a list of 60 selected through the header, with 3 rows of it loaded. */
			async function selectAllOf60() {
				await reloadWith([corrente, carteira, poupanca], 60);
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
				await uncheck('Carteira');

				await reloadWith([corrente, poupanca], 60);
				expect(counter()).toBe('60 contas · 59 selecionadas');

				await reloadWith([corrente, carteira, poupanca], 60);
				expect(rowCheckbox('Carteira').checked).toBe(false);
				expect(rowCheckbox('Conta corrente').checked).toBe(true);
			});

			it('should stop counting an unselected row once it is deleted here (FR-032)', async () => {
				await selectAllOf60();
				await uncheck('Carteira');

				rowButton(1, 'Excluir').click();
				httpTesting.expectOne(`${baseUrl}/${carteira.id}`).flush(null, { status: 204, statusText: 'No Content' });
				expectList().flush(page([corrente, poupanca], 59));
				await fixture.whenStable();

				expect(counter()).toBe('59 contas · 59 selecionadas');
			});

			it('should never count fewer than the marked rows on screen (FR-032)', async () => {
				await selectAllOf60();
				await uncheck('Carteira', 'Poupança');

				await reloadWith([corrente], 2);

				expect(counter()).toBe('2 contas · 1 selecionada');
			});

			it('should only keep loaded rows selected one by one after a reload that failed and one that worked', async () => {
				await uncheck('Conta corrente', 'Poupança');

				headerButton('Recarregar')!.click();
				expectList().flush(null, { status: 500, statusText: 'Server Error' });
				await fixture.whenStable();

				await reloadWith([corrente, carteira]);

				expect(counter()).toBe('2 contas · 1 selecionada');
				expect(rowCheckbox('Conta corrente').checked).toBe(true);
			});
		});
	});

	describe('a change that ends after its page was left (002 FR-048)', () => {
		let landed: Mock<() => void>;

		beforeEach(async () => {
			landed = vi.fn<() => void>();
			TestBed.inject(LateChanges).landed.subscribe(landed);
			await flushList([carteira]);
		});

		it('should tell the open page of an undone deletion, asking for nothing (scenario 38)', async () => {
			rowButton(0, 'Excluir').click();
			httpTesting.expectOne(`${baseUrl}/${carteira.id}`).flush(null, { status: 204, statusText: 'No Content' });
			await flushList([]);
			fixture.destroy();

			snackBarAction.next();
			const request = httpTesting.expectOne((req) => req.method === 'POST' && req.url === baseUrl);
			expect(landed).not.toHaveBeenCalled();
			request.flush({ ...carteira, id: 'restaurada' }, { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenLastCalledWith('Conta "Carteira" restaurada.', undefined, { duration: 3000 });
			expect(landed).toHaveBeenCalledOnce();
			expectNoListRequest();
		});

		it('should tell the open page of a deletion that is only undone at the second try', async () => {
			rowButton(0, 'Excluir').click();
			httpTesting.expectOne(`${baseUrl}/${carteira.id}`).flush(null, { status: 204, statusText: 'No Content' });
			await flushList([]);
			fixture.destroy();
			const retry = new Subject<void>();
			snackBar.open.mockReturnValue({ onAction: () => retry });

			snackBarAction.next();
			httpTesting.expectOne(baseUrl).error(new ProgressEvent('error'));
			expect(landed).not.toHaveBeenCalled();
			retry.next();
			httpTesting.expectOne(baseUrl).flush({ ...carteira, id: 'restaurada' }, { status: 201, statusText: 'Created' });

			expect(landed).toHaveBeenCalledOnce();
			expectNoListRequest();
		});

		it('should tell the open page of a save accepted after leaving', () => {
			button('Nova conta').click();
			dialog.open.mock.lastCall![1].data.save({ name: 'Nova', color: '#1E88E5' }).subscribe();
			const request = httpTesting.expectOne((req) => req.method === 'POST' && req.url === baseUrl);
			fixture.destroy();

			request.flush(carteira, { status: 201, statusText: 'Created' });

			expect(landed).toHaveBeenCalledOnce();
			expectNoListRequest();
		});

		it('should read the list again, once, when it is the open page, keeping what the user was doing (scenario 40)', async () => {
			const name = element.querySelector<HTMLInputElement>('app-accounts-filters input')!;
			const row = element.querySelector('tr[mat-row]');
			name.focus();
			name.value = 'Nub';
			name.dispatchEvent(new Event('input'));
			TestBed.tick();

			TestBed.inject(LateChanges).notify();

			const req = expectList();
			expect(asked(req)).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=100`);
			req.flush(page([carteira, corrente]));
			await settle();
			TestBed.tick();
			expect(column('name')).toEqual([carteira.name, corrente.name]);
			expect(element.querySelector('tr[mat-row]')).toBe(row);
			expect(document.activeElement).toBe(name);
			expect(name.value).toBe('Nub');
		});
	});

	describe('the address', () => {
		/** Opens the page again at an address, as a saved link does. */
		async function openAt(address: string) {
			fixture.destroy();
			await TestBed.inject(Router).navigateByUrl(address);
			fixture = TestBed.createComponent(AccountsPage);
			element = fixture.nativeElement;
		}

		it('should open at the start and drop `page` and `pageSize` from the address (scenario 12)', async () => {
			await openAt('/?page=3&pageSize=25');

			const req = expectList();
			expect(asked(req)).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=50`);
			req.flush(page([corrente]));
			await settle();
			TestBed.tick();
			await settle();

			expect(TestBed.inject(Router).url).toBe('/');
		});

		/** Lets the router write the address. */
		async function written() {
			TestBed.tick();
			await settle();
			TestBed.tick();
			return TestBed.inject(Router).url;
		}

		it('should open with the filters, the month and the sort of the address, in one request (007, FR-003)', async () => {
			await openAt('/?withTransaction=true&balanceSign=negative&month=2026-07&orderBy=balance&asc=false');

			const req = expectList();
			expect(asked(req)).toBe(
				'withTransaction=true&balanceSign=negative&dateRef=2026-07-01&orderBy=balance&asc=false&page=1&pageSize=50',
			);
			req.flush(page([corrente]));
			await written();
			expect(element.querySelector<HTMLInputElement>('app-month-field input')!.value).toBe('07/2026');
			expect(listRequests()).toHaveLength(0);
		});

		it('should open in the current month and drop what is invalid from the address (007, FR-004)', async () => {
			await openAt('/?withTransaction=sim&balanceSign=1&month=2026-13&orderBy=id&asc=true');

			const req = expectList();
			expect(asked(req)).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=50`);
			req.flush(page([corrente]));

			expect(await written()).toBe('/');
		});

		it('should drop the defaults and half a sort from the address, in one request (007, FR-004)', async () => {
			await openAt(`/?month=${currentMonth.slice(0, 7)}&orderBy=name&asc=true`);

			const req = expectList();
			expect(asked(req)).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=50`);
			req.flush(page([corrente]));
			expect(await written()).toBe('/');
			expect(listRequests()).toHaveLength(0);

			await TestBed.inject(Router).navigateByUrl('/?asc=false');
			expect(await written()).toBe('/');
			expect(listRequests()).toHaveLength(0);
		});

		it('should keep the filters, the month and the sort in the address, but not the name (007, FR-003)', async () => {
			await flushList([corrente]);
			const filters = fixture.debugElement.query(By.directive(AccountsFilters)).componentInstance.filters;

			filters.set({ name: 'itau', withTransaction: false, balanceSign: 'zero', month: new Date(2026, 6, 1) });
			sortBy('Saldo atual');

			expect(await written()).toBe(
				'/?withTransaction=false&balanceSign=zero&month=2026-07&orderBy=currentBalance&asc=false',
			);
			expectList().flush(page([]));
		});

		it.each([
			'withTransaction=true',
			'withTransaction=false',
			'balanceSign=positive',
			'balanceSign=negative',
			'balanceSign=zero',
			'orderBy=name&asc=false',
			'orderBy=currentBalance&asc=true',
			'orderBy=balance&asc=true',
			'orderBy=monthBalance&asc=true',
		])('should open with "%s", ask the API for it and keep it in the address (007, FR-003)', async (params) => {
			await openAt(`/?${params}`);

			const req = expectList();
			expect(asked(req)).toContain(params);
			req.flush(page([]));
			expect(await written()).toBe(`/?${params}`);
		});

		it('should empty the name when the address changes, and when the menu asks for the same one (007, FR-005)', async () => {
			await openAt('/?balanceSign=zero');
			expectList().flush(page([]));
			await written();
			const name = element.querySelector<HTMLInputElement>('app-accounts-filters input')!;
			async function search(text: string) {
				const { filters } = fixture.debugElement.query(By.directive(AccountsFilters)).componentInstance;
				filters.set({ ...filters(), name: text });
				const req = expectList();
				expect(asked(req)).toContain(`name=${text}`);
				req.flush(page([]));
				await fixture.whenStable();
				expect(name.value).toBe(text);
			}

			for (const text of ['abc', 'def']) {
				await search(text);
				await TestBed.inject(Router).navigateByUrl('/');
				const req = expectList();
				expect(asked(req)).toBe(`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=50`);
				req.flush(page([]));
				await fixture.whenStable();
				expect(name.value).toBe('');
			}

			await TestBed.inject(Router).navigateByUrl('/');
			expect(listRequests()).toHaveLength(0);
		});
	});
});
