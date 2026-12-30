import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, Subject } from 'rxjs';
import { provideLocale } from '../../../core/providers/locale.providers';
import { Account } from '../../../shared/accounts/account';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { Category } from '../../../shared/categories/category';
import { buildCategory } from '../../../shared/categories/category-fixture';
import { PagedList } from '../../../shared/paging/paged-list';
import { FORM_DIALOG } from '../../../shared/unsaved-changes/unsaved-changes';
import { LayoutDialog, LayoutDialogData } from '../../components/layout-dialog/layout-dialog';
import { buildImportLayout, buildImportReading } from '../../testing/import-fixtures';
import { ImportLayout, ImportLayoutInput } from '../../types/import-layout';
import { LayoutsPage } from './layouts-page';

registerLocaleData(localePt);

const LAYOUTS_URL = 'imports/layouts';

describe('LayoutsPage', () => {
	const corrente = buildAccount({ id: 'corrente', name: 'Conta corrente', color: '#8E24AA' });
	const poupanca = buildAccount({ id: 'poupanca', name: 'Poupança' });
	const mercado = buildCategory({ id: 'mercado', name: 'Mercado', color: '#1E88E5' });
	const nubank = buildImportLayout({
		id: 'nubank',
		name: 'Nubank',
		defaultAccountId: corrente.id,
		defaultCategoryId: mercado.id,
		reading: buildImportReading({ invertSign: true, skippedLines: 2 }),
	});
	const itau = buildImportLayout({ id: 'itau', name: 'Itaú' });
	/** The same name as the first one: they both show, in the order of the API (edge case). */
	const nubank2 = buildImportLayout({ id: 'nubank-2', name: 'Nubank', defaultAccountId: 'conta-excluida' });

	let fixture: ComponentFixture<LayoutsPage>;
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
		fixture = TestBed.createComponent(LayoutsPage);
		element = fixture.nativeElement;
	});

	afterEach(() => httpTesting.verify());

	function expectList(): TestRequest {
		TestBed.tick();
		return httpTesting.expectOne(
			(req) => req.method === 'GET' && req.url === LAYOUTS_URL && req.params.get('pageSize') !== '100',
		);
	}

	function expectNoListRequest() {
		TestBed.tick();
		httpTesting.expectNone((req) => req.method === 'GET' && req.url === LAYOUTS_URL);
	}

	function expectLists(): { accounts: TestRequest; categories: TestRequest } {
		TestBed.tick();
		return {
			accounts: httpTesting.expectOne((req) => req.method === 'GET' && req.url === 'accounts'),
			categories: httpTesting.expectOne((req) => req.method === 'GET' && req.url === 'categories'),
		};
	}

	function page<T>(items: T[], total = items.length): PagedList<T> {
		return { items, total };
	}

	/** Answers the three requests the page makes when it opens. */
	async function load(
		layouts: ImportLayout[] = [nubank, itau],
		accounts: Account[] = [corrente, poupanca],
		categories: Category[] = [mercado],
	) {
		const lists = expectLists();
		const layoutsRequest = expectList();
		lists.accounts.flush(page(accounts));
		lists.categories.flush(page(categories));
		layoutsRequest.flush(page(layouts));
		await fixture.whenStable();
	}

	async function flushList(layouts: ImportLayout[]) {
		expectList().flush(page(layouts));
		await fixture.whenStable();
	}

	function column(name: string) {
		return Array.from(element.querySelectorAll(`tr[mat-row] .mat-column-${name}`)).map((cell) =>
			cell.textContent?.trim(),
		);
	}

	function noDataRow() {
		return element.querySelector('td[colspan]');
	}

	function rowButton(row: number, label: 'Editar' | 'Excluir') {
		return element.querySelectorAll<HTMLButtonElement>(`tr[mat-row] button[aria-label="${label}"]`)[row];
	}

	function headerButton(label: string) {
		return element.querySelector<HTMLButtonElement>(`app-page-header button[aria-label="${label}"]`);
	}

	function failWithoutResponse(req: TestRequest) {
		req.error(new ProgressEvent('error'), { status: 0, statusText: '' });
	}

	/** Answers the dialog as the user would: saves `input` through the `save` the page gave it, or cancels. */
	function dialogReturns(input: ImportLayoutInput | undefined) {
		dialog.open.mockImplementation(
			(_dialog: unknown, config: { data: { save: (input: ImportLayoutInput) => Observable<unknown> } }) => {
				if (input) config.data.save(input).subscribe({ error: () => undefined });
				return { afterClosed: () => of(input) };
			},
		);
	}

	describe('header', () => {
		beforeEach(() => load());

		it('should be titled "Layouts de importação", with "Importar" going back to the import', () => {
			const link = element.querySelector<HTMLAnchorElement>('app-page-header a');

			expect(element.querySelector('app-page-header h1')?.textContent?.trim()).toBe('Layouts de importação');
			expect(link?.textContent).toContain('Importar');
			expect(link?.getAttribute('href')).toBe('/import');
		});

		it('should not offer to create a layout', () => {
			expect(
				Array.from(element.querySelectorAll('app-page-header button, app-page-header a')).map((el) =>
					el.textContent?.trim(),
				),
			).not.toContain('Novo layout');
		});
	});

	describe('loading', () => {
		it('should ask for the first page of 10 layouts and for every account and category', () => {
			const lists = expectLists();
			const req = expectList();

			expect(req.request.params.toString()).toBe('page=1&pageSize=10');
			expect(lists.accounts.request.params.get('pageSize')).toBe('100');
			expect(lists.categories.request.params.get('pageSize')).toBe('100');
		});

		it('should list the layouts in the API order, with the default account and category as chips', async () => {
			await load([nubank, itau]);

			expect(column('name')).toEqual(['Nubank', 'Itaú']);
			expect(column('account')).toEqual(['Conta corrente', '']);
			expect(column('category')).toEqual(['Mercado', '']);
			expect(element.querySelectorAll('tr[mat-row] mat-chip')).toHaveLength(2);
		});

		it('should list layouts with the same name, all of them', async () => {
			await load([nubank, nubank2]);

			expect(column('name')).toEqual(['Nubank', 'Nubank']);
		});

		it('should leave a default account that is not in the lists empty', async () => {
			await load([nubank2]);

			expect(column('account')).toEqual(['']);
		});

		it('should say when there are no layouts, with a link to the import', async () => {
			await load([]);

			expect(noDataRow()?.textContent?.trim()).toBe('Nenhum layout salvo. Crie um ao importar um arquivo.');
			expect(noDataRow()?.querySelector('a')?.getAttribute('href')).toBe('/import');
		});

		it('should show a spinner while it loads', () => {
			TestBed.tick();
			fixture.detectChanges();

			expect(noDataRow()?.querySelector('mat-progress-spinner')).not.toBeNull();
			httpTesting.match(() => true);
		});

		it.each(['layouts', 'accounts', 'categories'] as const)(
			'should say when the %s fail, and try again',
			async (failing) => {
				const lists = expectLists();
				const layoutsRequest = expectList();
				const fail = (req: TestRequest) => req.flush(null, { status: 500, statusText: 'Server Error' });
				if (failing === 'accounts') fail(lists.accounts);
				else lists.accounts.flush(page([corrente]));
				if (failing === 'categories') fail(lists.categories);
				else lists.categories.flush(page([mercado]));
				if (failing === 'layouts') fail(layoutsRequest);
				else layoutsRequest.flush(page([nubank]));
				await fixture.whenStable();

				expect(column('name')).toEqual([]);
				expect(noDataRow()?.textContent).toContain('Não foi possível carregar os layouts.');

				Array.from(noDataRow()!.querySelectorAll('button'))
					.find((button) => button.textContent?.trim() === 'Tentar de novo')!
					.click();
				await load([nubank]);

				expect(column('name')).toEqual(['Nubank']);
			},
		);

		it('should reload from the header', async () => {
			await load([nubank]);

			headerButton('Recarregar')!.click();
			await load([nubank, itau]);

			expect(column('name')).toEqual(['Nubank', 'Itaú']);
		});

		it('should also read the accounts and the categories again, where a new default would be (FR-041)', async () => {
			await load([nubank], [corrente], [mercado]);

			headerButton('Recarregar')!.click();
			await load([{ ...nubank, defaultAccountId: poupanca.id }], [corrente, poupanca], [mercado]);

			expect(column('account')).toEqual([poupanca.name]);
		});
	});

	describe('paging', () => {
		function paginator() {
			return element.querySelector('app-list-paginator');
		}

		async function openAt(address: string) {
			fixture.destroy();
			await TestBed.inject(Router).navigateByUrl(address);
			fixture = TestBed.createComponent(LayoutsPage);
			element = fixture.nativeElement;
		}

		it('should show the paginator under the rows', async () => {
			const lists = expectLists();
			expectList().flush(page([nubank], 60));
			lists.accounts.flush(page([]));
			lists.categories.flush(page([]));
			await fixture.whenStable();

			expect(paginator()?.querySelector('.mat-mdc-paginator-range-label')?.textContent?.trim()).toBe('1 – 10 de 60');
		});

		it('should ask for the next page, and put it in the address', async () => {
			const lists = expectLists();
			expectList().flush(page([nubank], 60));
			lists.accounts.flush(page([]));
			lists.categories.flush(page([]));
			await fixture.whenStable();

			paginator()!.querySelector<HTMLButtonElement>('button[aria-label="Próxima página"]')!.click();

			const req = expectList();
			expect(req.request.params.toString()).toBe('page=2&pageSize=10');
			req.flush(page([itau], 60));
			TestBed.tick();
			await new Promise((resolve) => setTimeout(resolve));
			expect(TestBed.inject(Router).url).toBe('/?page=2');
		});

		it('should open at the page and size of the address', async () => {
			await openAt('/?page=3&pageSize=25');

			const lists = expectLists();
			expect(expectList().request.params.toString()).toBe('page=3&pageSize=25');
			lists.accounts.flush(page([]));
			lists.categories.flush(page([]));
		});

		it('should hide the paginator when there is no layout', async () => {
			await load([]);

			expect(paginator()).toBeNull();
		});
	});

	describe('editing', () => {
		beforeEach(() => load([nubank, itau, nubank2]));

		it('should open "Editar layout" with the definition, the defaults and the lists', () => {
			dialogReturns(undefined);

			rowButton(0, 'Editar').click();

			expect(dialog.open).toHaveBeenCalledWith(LayoutDialog, {
				...FORM_DIALOG,
				data: {
					mode: 'edit',
					name: 'Nubank',
					accountId: corrente.id,
					categoryId: mercado.id,
					reading: nubank.reading,
					accounts: expect.any(Function),
					categories: expect.any(Function),
					save: expect.any(Function),
				} satisfies LayoutDialogData,
			});
			const data = dialog.open.mock.lastCall![1].data as LayoutDialogData;
			expect(data.accounts()).toEqual([corrente, poupanca]);
			expect(data.categories()).toEqual([mercado]);
		});

		it('should hand over the defaults the layout has even when they are not in the lists (the dialog shows "Nenhuma")', () => {
			dialogReturns(undefined);

			rowButton(2, 'Editar').click();

			const data = dialog.open.mock.calls[0][1].data as LayoutDialogData;
			expect(data.accounts().map((account) => account.id)).not.toContain(data.accountId);
			expect(data.accountId).toBe('conta-excluida');
		});

		it('should update the layout with what the dialog saves, say so and reload', async () => {
			const input: ImportLayoutInput = {
				name: 'Nubank cartão',
				defaultAccountId: null,
				defaultCategoryId: mercado.id,
				reading: buildImportReading({ skippedLines: 5 }),
			};
			dialogReturns(input);

			rowButton(0, 'Editar').click();

			const req = httpTesting.expectOne(`${LAYOUTS_URL}/${nubank.id}`);
			expect(req.request.method).toBe('PUT');
			expect(req.request.body).toEqual(input);
			req.flush({ ...nubank, ...input });

			expect(snackBar.open).toHaveBeenCalledWith('Layout salvo.', undefined, { duration: 3000 });
			await flushList([{ ...nubank, ...input }, itau]);
			expect(column('name')).toEqual(['Nubank cartão', 'Itaú']);
		});

		it('should do nothing when the dialog is cancelled', () => {
			dialogReturns(undefined);

			rowButton(0, 'Editar').click();

			httpTesting.expectNone(`${LAYOUTS_URL}/${nubank.id}`);
			expectNoListRequest();
			expect(snackBar.open).not.toHaveBeenCalled();
		});

		it('should show the detail of the API refusal and not reload', () => {
			dialogReturns({ name: 'Itaú', defaultAccountId: null, defaultCategoryId: null, reading: nubank.reading });

			rowButton(0, 'Editar').click();

			httpTesting
				.expectOne(`${LAYOUTS_URL}/${nubank.id}`)
				.flush({ status: 409, detail: 'Já existe um layout com esse nome.' }, { status: 409, statusText: 'Conflict' });

			expect(snackBar.open).toHaveBeenCalledWith('Já existe um layout com esse nome.', 'Fechar', { duration: 5000 });
			expectNoListRequest();
		});

		it('should read the page again when something no longer exists, changing what the dialog offers (FR-073)', async () => {
			dialogReturns({ name: 'X', defaultAccountId: corrente.id, defaultCategoryId: null, reading: nubank.reading });
			rowButton(0, 'Editar').click();
			const data = dialog.open.mock.lastCall![1].data as LayoutDialogData;

			httpTesting
				.expectOne(`${LAYOUTS_URL}/${nubank.id}`)
				.flush({ detail: 'Conta não encontrada.' }, { status: 404, statusText: 'Not Found' });
			const lists = expectLists();
			lists.accounts.flush(page([poupanca]));
			lists.categories.flush(page([mercado]));
			await flushList([{ ...nubank, defaultAccountId: null }, itau]);

			expect(data.accounts()).toEqual([poupanca]);
			expect(data.categories()).toEqual([mercado]);
		});

		it('should keep what the dialog offers when the lists fail to load (FR-073)', async () => {
			dialogReturns({ name: 'X', defaultAccountId: corrente.id, defaultCategoryId: null, reading: nubank.reading });
			rowButton(0, 'Editar').click();
			const data = dialog.open.mock.lastCall![1].data as LayoutDialogData;
			const offered = { accounts: data.accounts(), categories: data.categories() };

			httpTesting
				.expectOne(`${LAYOUTS_URL}/${nubank.id}`)
				.flush({ detail: 'Conta não encontrada.' }, { status: 404, statusText: 'Not Found' });
			const lists = expectLists();
			lists.accounts.error(new ProgressEvent('error'));
			lists.categories.error(new ProgressEvent('error'));
			await flushList([nubank, itau]);

			expect(offered.accounts).not.toEqual([]);
			expect({ accounts: data.accounts(), categories: data.categories() }).toEqual(offered);
		});

		it('should show a fallback message when the refusal has no detail', () => {
			dialogReturns({ name: 'X', defaultAccountId: null, defaultCategoryId: null, reading: nubank.reading });

			rowButton(0, 'Editar').click();

			failWithoutResponse(httpTesting.expectOne(`${LAYOUTS_URL}/${nubank.id}`));

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível salvar o layout.', 'Fechar', { duration: 5000 });
		});
	});

	describe('deleting', () => {
		beforeEach(() => load([nubank, itau]));

		function deleteItau() {
			rowButton(1, 'Excluir').click();
			const req = httpTesting.expectOne(`${LAYOUTS_URL}/${itau.id}`);
			expect(req.request.method).toBe('DELETE');
			return req;
		}

		function progressBar() {
			return element.querySelector('mat-card.table mat-progress-bar');
		}

		it('should delete at once, with no confirmation, reload and offer to undo', async () => {
			deleteItau().flush(null, { status: 204, statusText: 'No Content' });

			expect(dialog.open).not.toHaveBeenCalled();
			expect(snackBar.open).toHaveBeenCalledWith('Layout "Itaú" excluído.', 'Desfazer', { duration: 10000 });
			await flushList([nubank]);
			expect(column('name')).toEqual(['Nubank']);
		});

		it('should create the layout again with the same data, showing the progress, when it is undone', async () => {
			deleteItau().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([nubank]);

			snackBarAction.next();
			fixture.detectChanges();
			expect(progressBar()!.getAttribute('aria-label')).toBe('Restaurando o layout');

			const req = httpTesting.expectOne(LAYOUTS_URL);
			expect(req.request.method).toBe('POST');
			expect(req.request.body).toEqual({
				name: itau.name,
				defaultAccountId: itau.defaultAccountId,
				defaultCategoryId: itau.defaultCategoryId,
				reading: itau.reading,
			});
			req.flush({ ...itau, id: 'itau-2' }, { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenCalledWith('Layout "Itaú" restaurado.', undefined, { duration: 3000 });
			await flushList([nubank, { ...itau, id: 'itau-2' }]);
			expect(progressBar()).toBeNull();
		});

		it('should show why the restoration was refused', async () => {
			deleteItau().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([nubank]);

			snackBarAction.next();
			httpTesting
				.expectOne(LAYOUTS_URL)
				.flush({ status: 404, detail: 'Conta não encontrada.' }, { status: 404, statusText: 'Not Found' });

			expect(snackBar.open).toHaveBeenLastCalledWith(
				'Não foi possível restaurar o layout "Itaú". Conta não encontrada.',
				'Fechar',
				{ duration: 5000 },
			);
		});

		it('should offer to restore it again, with the same data, when the API does not answer', async () => {
			deleteItau().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([nubank]);
			// Each message has its own action.
			const retry = new Subject<void>();
			snackBar.open.mockReturnValue({ onAction: () => retry });

			snackBarAction.next();
			const first = httpTesting.expectOne(LAYOUTS_URL);
			first.error(new ProgressEvent('error'));
			expect(snackBar.open).toHaveBeenLastCalledWith('Não foi possível restaurar o layout "Itaú".', 'Tentar de novo', {
				duration: 10000,
			});

			retry.next();
			const second = httpTesting.expectOne(LAYOUTS_URL);
			expect(second.request.method).toBe('POST');
			expect(second.request.body).toEqual(first.request.body);
			second.flush({ ...itau, id: 'itau-2' }, { status: 201, statusText: 'Created' });
			await flushList([nubank, { ...itau, id: 'itau-2' }]);
		});

		it('should not send a second POST when "Desfazer" is used again before the response', async () => {
			deleteItau().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([nubank]);

			snackBarAction.next();
			snackBarAction.next();

			const requests = httpTesting.match((req) => req.method === 'POST');
			expect(requests).toHaveLength(1);
			requests[0].flush({ ...itau, id: 'itau-2' }, { status: 201, statusText: 'Created' });
			await flushList([nubank, { ...itau, id: 'itau-2' }]);
		});

		it('should show the detail of the refusal to delete', () => {
			deleteItau().flush({ status: 404, detail: 'O layout não existe mais.' }, { status: 404, statusText: 'Not Found' });

			expect(snackBar.open).toHaveBeenCalledWith('O layout não existe mais.', 'Fechar', { duration: 5000 });
			expectNoListRequest();
		});

		it('should show a fallback message when deleting fails without a detail, freeing the row', () => {
			failWithoutResponse(deleteItau());
			fixture.detectChanges();

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível excluir o layout.', 'Fechar', { duration: 5000 });
			expect(rowButton(1, 'Excluir').getAttribute('aria-disabled')).toBeNull();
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
			await flushList([nubank]);
		});
	});
});
