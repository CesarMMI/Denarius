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
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { MonthField } from '../../../shared/date/components/month-field/month-field';
import { AccountForm } from '../../components/account-form/account-form';
import { AccountsFilters } from '../../components/accounts-filters/accounts-filters';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { PagedList } from '../../../shared/paging/paged-list';
import { Account } from '../../../shared/accounts/account';
import { AccountsPage } from './accounts-page';

registerLocaleData(localePt);

describe('AccountsPage', () => {
	const baseUrl = 'accounts';
	const currentMonth = DateUtils.toDateKey(DateUtils.currentMonth());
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

	afterEach(() => httpTesting.verify());

	function expectList(): TestRequest {
		TestBed.tick();
		return httpTesting.expectOne((req) => req.method === 'GET' && req.url === baseUrl);
	}

	/** A page of the list; the total counts every page. */
	function page(accounts: Account[], total = accounts.length): PagedList<Account> {
		return { items: accounts, total };
	}

	async function flushList(accounts: Account[]) {
		expectList().flush(page(accounts));
		await fixture.whenStable();
	}

	function expectNoListRequest() {
		TestBed.tick();
		httpTesting.expectNone((req) => req.method === 'GET' && req.url === baseUrl);
	}

	function column(name: string) {
		return Array.from(element.querySelectorAll(`tr[mat-row] .mat-column-${name}`)).map((cell) =>
			cell.textContent?.trim(),
		);
	}

	function noDataRow() {
		return element.querySelector('td[colspan]')?.textContent?.trim();
	}

	function button(text: string) {
		return Array.from(element.querySelectorAll('button')).find((b) => b.textContent?.trim().endsWith(text))!;
	}

	function headerButton(label: string) {
		return element.querySelector<HTMLButtonElement>(`app-page-header button[aria-label="${label}"]`);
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

	function tooltip(target: HTMLElement) {
		return fixture.debugElement
			.queryAll(By.directive(MatTooltip))
			.find((el) => el.nativeElement === target)!
			.injector.get(MatTooltip).message;
	}

	/** The menu opens in an overlay, outside the page. */
	async function openSortMenu() {
		element.querySelector<HTMLButtonElement>('app-sort-menu button')!.click();
		await fixture.whenStable();
		return Array.from(document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel [mat-menu-item]'));
	}

	async function sortBy(label: string) {
		(await openSortMenu()).find((item) => item.textContent?.includes(label))!.click();
	}

	function failWithoutResponse(req: TestRequest) {
		req.error(new ProgressEvent('error'), { status: 0, statusText: '' });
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
		it('should request the accounts of the current month, sorted by name, when opened', () => {
			expect(expectList().request.params.toString()).toBe(
				`dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=10`,
			);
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
		});

		it('should show an error and reload from the header', async () => {
			expectList().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			expect(noDataRow()).toBe('Não foi possível carregar as contas.');

			headerButton('Recarregar')!.click();
			await flushList([corrente]);

			expect(column('name')).toEqual(['Conta corrente']);
		});
	});

	describe('month', () => {
		beforeEach(async () => {
			await flushList([corrente, carteira]);
			headerButton('Exibir filtros')!.click();
			await fixture.whenStable();
		});

		it('should be in the filters card, with the current month', () => {
			expect(element.querySelector('mat-card.filters app-accounts-filters app-month-field')).not.toBeNull();
			expect(monthField().value()).toEqual(DateUtils.currentMonth());
		});

		it('should reload with the balances of the month picked, and link the movement to it', async () => {
			pickMonth(new Date(2026, 8, 1));

			const req = expectList();
			expect(req.request.params.get('dateRef')).toBe('2026-09-01');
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

		it('should be hidden until shown from the header', async () => {
			expect(filters()).toBeUndefined();
			expect(tooltip(headerButton('Exibir filtros')!)).toBe('Exibir filtros');

			headerButton('Exibir filtros')!.click();
			await fixture.whenStable();
			expect(filters()).toBeDefined();

			headerButton('Ocultar filtros')!.click();
			await fixture.whenStable();
			expect(filters()).toBeUndefined();
		});

		it('should reload with the filters chosen, keeping the month', async () => {
			headerButton('Exibir filtros')!.click();
			await fixture.whenStable();

			filters()!.filters.update((chosen) => ({
				...chosen,
				name: 'corr',
				withTransaction: true,
				balanceSign: 'negative',
			}));

			expect(expectList().request.params.toString()).toBe(
				`name=corr&withTransaction=true&balanceSign=negative&dateRef=${currentMonth}&orderBy=name&asc=true&page=1&pageSize=10`,
			);
		});
	});

	describe('sort', () => {
		beforeEach(() => flushList([corrente, carteira]));

		it('should offer the name and each of the three balances, both ways', async () => {
			expect(headerButton('Ordenar: Nome (A–Z)')).not.toBeNull();

			const labels = (await openSortMenu()).map((item) => item.textContent?.trim());
			expect(labels.map((label) => label?.replace(/^check\s*/, ''))).toEqual([
				'Nome (A–Z)',
				'Nome (Z–A)',
				'Maior saldo atual primeiro',
				'Menor saldo atual primeiro',
				'Maior saldo no fim do mês primeiro',
				'Menor saldo no fim do mês primeiro',
				'Maior movimento do mês primeiro',
				'Menor movimento do mês primeiro',
			]);
		});

		it.each([
			['Maior saldo atual primeiro', 'currentBalance', false],
			['Menor saldo no fim do mês primeiro', 'balance', true],
			['Maior movimento do mês primeiro', 'monthBalance', false],
			['Nome (Z–A)', 'name', false],
		])('should reload sorted by "%s"', async (label, orderBy, asc) => {
			await sortBy(label);

			const params = expectList().request.params;
			expect(params.get('orderBy')).toBe(orderBy);
			expect(params.get('asc')).toBe(String(asc));
		});

		it('should not reload when the sort in use is chosen again', async () => {
			await sortBy('Nome (A–Z)');

			expectNoListRequest();
		});
	});

	describe('saving', () => {
		beforeEach(() => flushList([corrente, carteira]));

		it('should create an account from the form and reload', async () => {
			dialogReturns({ name: 'Poupança', color: '#123456' });
			button('Nova conta').click();

			expect(dialog.open).toHaveBeenCalledWith(AccountForm, { data: { account: undefined, save: expect.any(Function) } });
			const req = httpTesting.expectOne(baseUrl);
			expect(req.request.method).toBe('POST');
			expect(req.request.body).toEqual({ name: 'Poupança', color: '#123456' });
			req.flush(poupanca, { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenCalledWith('Conta criada.', undefined, { duration: 3000 });
			await flushList([corrente, carteira, poupanca]);
			expect(column('name')).toContain('Poupança');
		});

		it('should update the account edited and reload', async () => {
			dialogReturns({ name: 'Conta do banco', color: corrente.color });
			rowButton(0, 'Editar').click();

			expect(dialog.open).toHaveBeenCalledWith(AccountForm, { data: { account: corrente, save: expect.any(Function) } });
			const req = httpTesting.expectOne(`${baseUrl}/${corrente.id}`);
			expect(req.request.method).toBe('PUT');
			expect(req.request.body).toEqual({ name: 'Conta do banco', color: corrente.color });
			req.flush({ ...corrente, name: 'Conta do banco' });

			expect(snackBar.open).toHaveBeenCalledWith('Conta salva.', undefined, { duration: 3000 });
			await flushList([{ ...corrente, name: 'Conta do banco' }, carteira]);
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
				.flush({ status: 400, detail: 'O nome da conta não pode ser vazio.' }, { status: 400, statusText: 'Bad Request' });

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

		function deleteCarteira() {
			rowButton(1, 'Excluir').click();
			const req = httpTesting.expectOne(`${baseUrl}/${carteira.id}`);
			expect(req.request.method).toBe('DELETE');
			return req;
		}

		function progressBar() {
			return element.querySelector('mat-card.table mat-progress-bar');
		}

		it('should delete the account, reload and offer to undo', async () => {
			deleteCarteira().flush(null, { status: 204, statusText: 'No Content' });

			expect(snackBar.open).toHaveBeenCalledWith('Conta excluída.', 'Desfazer', { duration: 5000 });
			await flushList([corrente]);
			expect(column('name')).toEqual(['Conta corrente']);
		});

		it('should create the account again, showing the progress, when the deletion is undone', async () => {
			deleteCarteira().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([corrente]);

			snackBarAction.next();
			fixture.detectChanges();
			expect(progressBar()!.getAttribute('aria-label')).toBe('Restaurando a conta');

			const req = httpTesting.expectOne(baseUrl);
			expect(req.request.method).toBe('POST');
			expect(req.request.body).toEqual({ name: carteira.name, color: carteira.color });
			req.flush({ ...carteira, id: 'carteira-2' }, { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenCalledWith('Conta restaurada.', undefined, { duration: 3000 });
			await flushList([corrente, { ...carteira, id: 'carteira-2' }]);
			expect(progressBar()).toBeNull();
		});

		it('should show why the API refuses to delete an account with transactions', () => {
			deleteCarteira().flush(
				{ status: 400, detail: 'Não é possível excluir uma conta que possui transações associadas.' },
				{ status: 400, statusText: 'Bad Request' },
			);

			expect(snackBar.open).toHaveBeenCalledWith(
				'Não é possível excluir uma conta que possui transações associadas.',
				'Fechar',
				{ duration: 5000 },
			);
			expectNoListRequest();
		});

		it('should show a fallback message when deleting fails without a detail', () => {
			failWithoutResponse(deleteCarteira());

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível excluir a conta.', 'Fechar', { duration: 5000 });
			expectNoListRequest();
		});

		it('should not send another DELETE when "Excluir" is clicked again before the response', async () => {
			rowButton(1, 'Excluir').click();
			fixture.detectChanges();
			rowButton(1, 'Excluir').click();

			TestBed.tick();
			const requests = httpTesting.match((req) => req.method === 'DELETE');
			expect(requests).toHaveLength(1);

			requests[0].flush(null, { status: 204, statusText: 'No Content' });
			await flushList([corrente]);
		});
	});

	describe('paging', () => {
		function paginator() {
			return element.querySelector('app-list-paginator');
		}

		function rangeLabel() {
			return paginator()?.querySelector('.mat-mdc-paginator-range-label')?.textContent?.trim();
		}

		function asked(req: TestRequest) {
			return { page: req.request.params.get('page'), pageSize: req.request.params.get('pageSize') };
		}

		async function openAt(address: string) {
			fixture.destroy();
			await TestBed.inject(Router).navigateByUrl(address);
			fixture = TestBed.createComponent(AccountsPage);
			element = fixture.nativeElement;
		}

		async function address() {
			TestBed.tick();
			await new Promise((resolve) => setTimeout(resolve));
			return TestBed.inject(Router).url;
		}

		it('should ask for the first page of 10', () => {
			const req = expectList();
			expect(asked(req)).toEqual({ page: '1', pageSize: '10' });
			req.flush(page([corrente]));
		});

		it('should ask for the next page once, and put it in the address', async () => {
			expectList().flush(page([corrente, carteira], 60));
			await fixture.whenStable();
			expect(rangeLabel()).toBe('1 – 10 de 60');

			paginator()!.querySelector<HTMLButtonElement>('button[aria-label="Próxima página"]')!.click();

			const req = expectList();
			expect(asked(req)).toEqual({ page: '2', pageSize: '10' });
			expect(await address()).toBe('/?page=2');
			req.flush(page([poupanca], 60));
		});

		it('should open at the page and size of the address', async () => {
			await openAt('/?page=3&pageSize=25');

			expect(asked(expectList())).toEqual({ page: '3', pageSize: '25' });
		});

		it('should go back to the first page in a single request when the month changes', async () => {
			await openAt('/?page=3&pageSize=25');
			expectList().flush(page([corrente], 60));
			headerButton('Exibir filtros')!.click();
			await fixture.whenStable();

			filters()!.filters.update((value) => ({ ...value, month: new Date(2026, 8, 1) }));

			const req = expectList();
			expect(req.request.params.toString()).toBe('dateRef=2026-09-01&orderBy=name&asc=true&page=1&pageSize=25');
			req.flush(page([corrente], 60));
		});

		it('should go back to the first page in a single request when the sort changes', async () => {
			await openAt('/?page=3');
			expectList().flush(page([corrente], 60));
			await fixture.whenStable();

			await sortBy('Maior saldo atual primeiro');

			expect(asked(expectList())).toEqual({ page: '1', pageSize: '10' });
		});

		it('should hide the paginator when there is no account', async () => {
			await flushList([]);

			expect(paginator()).toBeNull();
		});
	});
});
