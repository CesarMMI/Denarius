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
import {
	DeleteWithTransactionsDialog,
	DeleteWithTransactionsDialogData,
} from '../../../shared/delete-with-transactions/delete-with-transactions-dialog';
import { LateChanges } from '../../../shared/late-changes/late-changes';
import { NameColorForm } from '../../../shared/name-color-form/name-color-form';
import { FakeIntersectionObserver } from '../../../shared/paging/testing/fake-intersection-observer';
import { CategoriesFilters } from '../../components/categories-filters/categories-filters';
import { buildCategory } from '../../../shared/categories/category-fixture';
import { PagedList } from '../../../shared/paging/paged-list';
import { Category } from '../../../shared/categories/category';
import { FORM_DIALOG } from '../../../shared/unsaved-changes/unsaved-changes';
import { CategoriesPage } from './categories-page';

registerLocaleData(localePt);

describe('CategoriesPage', () => {
	const baseUrl = 'categories';
	const mercado = buildCategory({
		id: 'mercado',
		name: 'Mercado',
		color: '#43A047',
		transactionCount: 14,
		balance: -1842.55,
		canDelete: false,
	});
	const educacao = buildCategory({ id: 'educacao', name: 'Educação', transactionCount: 0, balance: 0 });
	const salario = buildCategory({ id: 'salario', name: 'Salário', transactionCount: 1, balance: 8600 });

	let fixture: ComponentFixture<CategoriesPage>;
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
		fixture = TestBed.createComponent(CategoriesPage);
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
	function page(categories: Category[], total = categories.length): PagedList<Category> {
		return { items: categories, total };
	}

	async function flushList(categories: Category[]) {
		expectList().flush(page(categories));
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

	function filters(): CategoriesFilters | undefined {
		return fixture.debugElement.query(By.directive(CategoriesFilters))?.componentInstance;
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
			httpTesting.expectOne(`transactions?categoryId=${id}&page=1&pageSize=1`),
			httpTesting.expectOne(`${baseUrl}?orderBy=name&asc=true&page=1&pageSize=100`),
		];
	}

	function answerPreparation(id: string, count: number) {
		const [transactions, all] = preparationRequests(id);
		transactions.flush({ items: [], total: count });
		all.flush(page([mercado, educacao]));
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
		it('should request the first 50 categories, sorted by name, when opened', () => {
			expect(asked(expectList())).toBe('orderBy=name&asc=true&page=1&pageSize=50');
		});

		it('should show a spinner while loading', () => {
			const req = expectList();
			fixture.detectChanges();

			expect(spinner()).not.toBeNull();
			req.flush(page([]));
		});

		it('should list the categories in the API order', async () => {
			await flushList([mercado, educacao, salario]);

			expect(column('name')).toEqual(['Mercado', 'Educação', 'Salário']);
			expect(spinner()).toBeNull();
		});

		it('should show an error and reload from the header', async () => {
			expectList().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			expect(noDataRow()).toBe('Não foi possível carregar as categorias.');

			headerButton('Recarregar')!.click();
			await flushList([mercado]);

			expect(column('name')).toEqual(['Mercado']);
		});

		it('should keep the rows, without a spinner, while reloading from the header', async () => {
			await flushList([mercado, educacao]);

			headerButton('Recarregar')!.click();
			const req = expectList();
			fixture.detectChanges();

			// Two rows are loaded, so the reload asks for them in one page of 100 (FR-018, SC-006).
			expect(asked(req)).toBe('orderBy=name&asc=true&page=1&pageSize=100');
			expect(column('name')).toEqual(['Mercado', 'Educação']);
			expect(spinner()).toBeNull();

			req.flush(page([mercado, educacao, salario]));
			await fixture.whenStable();
			expect(column('name')).toEqual(['Mercado', 'Educação', 'Salário']);
		});

		it('should keep the rows, without a spinner, while reloading after saving', async () => {
			await flushList([mercado, educacao]);
			dialogReturns({ name: 'Pets', color: '#123456' });
			button('Nova categoria').click();
			httpTesting
				.expectOne(baseUrl)
				.flush(buildCategory({ id: 'pets', name: 'Pets' }), { status: 201, statusText: 'Created' });

			const req = expectList();
			fixture.detectChanges();

			expect(asked(req)).toBe('orderBy=name&asc=true&page=1&pageSize=100');
			expect(column('name')).toEqual(['Mercado', 'Educação']);
			expect(spinner()).toBeNull();

			req.flush(page([mercado, educacao, buildCategory({ id: 'pets', name: 'Pets' })]));
			await fixture.whenStable();
			expect(column('name')).toEqual(['Mercado', 'Educação', 'Pets']);
		});

		it('should be titled "Categorias", with "Recarregar" as the reload tooltip', async () => {
			await flushList([mercado]);

			expect(element.querySelector('app-page-header h1')?.textContent?.trim()).toBe('Categorias');
			expect(tooltip(headerButton('Recarregar')!)).toBe('Recarregar');
		});

		it('should show the error, as the first load does, when a reload fails (FR-018)', async () => {
			await flushList([mercado, educacao]);

			headerButton('Recarregar')!.click();
			expectList().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			expect(column('name')).toEqual([]);
			expect(noDataRow()).toBe('Não foi possível carregar as categorias.');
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
			await flushList([mercado]);

			expect(element.querySelector('app-list-paginator, mat-paginator')).toBeNull();
			expect(element.querySelector('[aria-haspopup="menu"]')).toBeNull();
			expect(headerButton('Exibir filtros')).toBeNull();
			expect(headerButton('Ocultar filtros')).toBeNull();
		});
	});

	describe('filters', () => {
		beforeEach(() => flushList([mercado, educacao]));

		it('should always be in view (FR-029)', () => {
			expect(filters()).toBeDefined();
			expect(element.querySelector('mat-card.filters app-categories-filters')).not.toBeNull();
		});

		it('should reload from the first batch with the filters chosen', () => {
			filters()!.filters.set({ name: 'mer', withTransaction: true, month: new Date(2026, 8, 1) });

			expect(asked(expectList())).toBe(
				'name=mer&withTransaction=true&dateRef=2026-09-01&orderBy=name&asc=true&page=1&pageSize=50',
			);
		});

		it('should link the counts to the transactions of the month chosen (FR-004)', async () => {
			filters()!.filters.update((current) => ({ ...current, month: new Date(2026, 2, 1) }));
			await flushList([mercado]);

			expect(element.querySelector('tr[mat-row] a')!.getAttribute('href')).toBe(
				`/transactions?categoryId=${mercado.id}&month=2026-03`,
			);
		});

		describe('when nothing changes', () => {
			function nameInput() {
				return element.querySelector<HTMLInputElement>('app-categories-filters input[matInput]')!;
			}

			/** Typed in the DOM: a harness would wait on the request the typing may send. */
			function typeName(text: string) {
				nameInput().value = text;
				nameInput().dispatchEvent(new Event('input'));
			}

			function pause() {
				return new Promise((resolve) => setTimeout(resolve, 300));
			}

			function pickMonth(month: Date) {
				const datepicker: MatDatepicker<Date> = fixture.debugElement.query(By.directive(MatDatepicker)).componentInstance;
				datepicker.monthSelected.emit(month);
			}

			async function applyName(text: string) {
				typeName(text);
				await pause();
				const req = expectList();
				expect(req.request.params.get('name')).toBe(text);
				req.flush(page([mercado]));
				await fixture.whenStable();
			}

			it('should not reload when the name is typed again as the text applied', async () => {
				await applyName('mer');

				typeName('me');
				typeName('mer');
				await pause();

				expectNoListRequest();
			});

			it('should not reload when leaving the name field after the text applied did not change', async () => {
				await applyName('mer');
				typeName('me');
				typeName('mer');
				await pause();
				// Answers what the typing may have sent; the test above covers it.
				TestBed.tick();
				httpTesting
					.match((req) => req.method === 'GET' && req.url === baseUrl)
					.forEach((req) => req.flush(page([mercado])));

				nameInput().dispatchEvent(new Event('blur'));

				expectNoListRequest();
			});

			it('should not reload when the month in use is picked again', async () => {
				pickMonth(new Date(2026, 8, 1));
				const req = expectList();
				expect(req.request.params.get('dateRef')).toBe('2026-09-01');
				req.flush(page([mercado]));
				await fixture.whenStable();

				pickMonth(new Date(2026, 8, 1));

				expectNoListRequest();
			});
		});
	});

	describe('sorting', () => {
		beforeEach(() => flushList([mercado, educacao]));

		it('should reload from the first batch sorted by the column clicked (FR-027)', () => {
			sortBy('Saldo');

			expect(asked(expectList())).toBe('orderBy=balance&asc=false&page=1&pageSize=50');
		});

		it('should invert the direction of the column in use', () => {
			sortBy('Nome');

			expect(asked(expectList())).toBe('orderBy=name&asc=false&page=1&pageSize=50');
		});
	});

	describe('saving', () => {
		beforeEach(() => flushList([mercado, educacao]));

		it('should create a category from the form and reload', async () => {
			dialogReturns({ name: 'Pets', color: '#123456' });
			button('Nova categoria').click();

			expect(dialog.open).toHaveBeenCalledWith(NameColorForm, {
				...FORM_DIALOG,
				data: { noun: 'categoria', item: undefined, save: expect.any(Function) },
			});
			const req = httpTesting.expectOne(baseUrl);
			expect(req.request.method).toBe('POST');
			expect(req.request.body).toEqual({ name: 'Pets', color: '#123456' });
			req.flush(buildCategory({ id: 'pets', name: 'Pets' }), { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenCalledWith('Categoria criada.', undefined, { duration: 3000 });
			const reload = expectList();
			expect(asked(reload)).toBe('orderBy=name&asc=true&page=1&pageSize=100');
			reload.flush(page([mercado, educacao, buildCategory({ id: 'pets', name: 'Pets' })]));
			await fixture.whenStable();
			expect(column('name')).toContain('Pets');
		});

		it('should update the category edited and reload', async () => {
			dialogReturns({ name: 'Feira', color: mercado.color });
			rowButton(0, 'Editar').click();

			expect(dialog.open).toHaveBeenCalledWith(NameColorForm, {
				...FORM_DIALOG,
				data: { noun: 'categoria', item: mercado, save: expect.any(Function) },
			});
			const req = httpTesting.expectOne(`${baseUrl}/${mercado.id}`);
			expect(req.request.method).toBe('PUT');
			expect(req.request.body).toEqual({ name: 'Feira', color: mercado.color });
			req.flush({ ...mercado, name: 'Feira' });

			expect(snackBar.open).toHaveBeenCalledWith('Categoria salva.', undefined, { duration: 3000 });
			await flushList([{ ...mercado, name: 'Feira' }, educacao]);
		});

		it('should do nothing when the form is cancelled', () => {
			dialogReturns(undefined);
			button('Nova categoria').click();

			expectNoListRequest();
			httpTesting.expectNone(baseUrl);
			expect(snackBar.open).not.toHaveBeenCalled();
		});

		it('should show the API error detail and not reload when saving fails', () => {
			dialogReturns({ name: '   ', color: '#43A047' });
			button('Nova categoria').click();

			httpTesting
				.expectOne(baseUrl)
				.flush(
					{ status: 400, title: 'Bad Request', detail: 'O nome da categoria não pode ser vazio.' },
					{ status: 400, statusText: 'Bad Request' },
				);

			expect(snackBar.open).toHaveBeenCalledWith('O nome da categoria não pode ser vazio.', 'Fechar', { duration: 5000 });
			expectNoListRequest();
		});

		it('should show a fallback message when the error has no detail', () => {
			dialogReturns({ name: 'X', color: '#000000' });
			rowButton(0, 'Editar').click();

			failWithoutResponse(httpTesting.expectOne(`${baseUrl}/${mercado.id}`));

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível salvar a categoria.', 'Fechar', { duration: 5000 });
		});
	});

	describe('deleting', () => {
		beforeEach(() => flushList([mercado, educacao]));

		function deleteEducacao() {
			rowButton(1, 'Excluir').click();
			const req = httpTesting.expectOne(`${baseUrl}/${educacao.id}`);
			expect(req.request.method).toBe('DELETE');
			return req;
		}

		it('should delete the category, reload and offer to undo', async () => {
			deleteEducacao().flush(null, { status: 204, statusText: 'No Content' });

			expect(snackBar.open).toHaveBeenCalledWith('Categoria "Educação" excluída.', 'Desfazer', { duration: 10000 });
			const reload = expectList();
			expect(asked(reload)).toBe('orderBy=name&asc=true&page=1&pageSize=100');
			reload.flush(page([mercado]));
			await fixture.whenStable();
			expect(column('name')).toEqual(['Mercado']);
		});

		it('should create the category again when the deletion is undone', async () => {
			deleteEducacao().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([mercado]);

			snackBarAction.next();

			const req = httpTesting.expectOne(baseUrl);
			expect(req.request.method).toBe('POST');
			expect(req.request.body).toEqual({ name: educacao.name, color: educacao.color });
			req.flush({ ...educacao, id: 'educacao-2' }, { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenCalledWith('Categoria "Educação" restaurada.', undefined, { duration: 3000 });
			await flushList([mercado, { ...educacao, id: 'educacao-2' }]);
		});

		it('should offer to restore it again, with the same data, when the API does not answer', async () => {
			deleteEducacao().flush(null, { status: 204, statusText: 'No Content' });
			await flushList([mercado]);
			// Each message has its own action.
			const retry = new Subject<void>();
			snackBar.open.mockReturnValue({ onAction: () => retry });

			snackBarAction.next();
			const first = httpTesting.expectOne(baseUrl);
			first.error(new ProgressEvent('error'));
			expect(snackBar.open).toHaveBeenLastCalledWith(
				'Não foi possível restaurar a categoria "Educação".',
				'Tentar de novo',
				{
					duration: 10000,
				},
			);

			retry.next();
			const second = httpTesting.expectOne(baseUrl);
			expect(second.request.method).toBe('POST');
			expect(second.request.body).toEqual(first.request.body);
			second.flush({ ...educacao, id: 'educacao-2' }, { status: 201, statusText: 'Created' });
			await flushList([mercado, { ...educacao, id: 'educacao-2' }]);
		});

		it('should ask what to do with the transactions when the API refuses because of them (scenario 19)', () => {
			dialogReturns(undefined);
			// The list is stale: the category gained transactions after it loaded.
			rowButton(1, 'Excluir').click();
			httpTesting
				.expectOne(`${baseUrl}/${educacao.id}`)
				.flush(
					{ status: 400, detail: 'Não é possível excluir uma categoria que possui transações associadas.' },
					{ status: 400, statusText: 'Bad Request' },
				);

			answerPreparation(educacao.id, 2);

			expect(snackBar.open).not.toHaveBeenCalled();
			expect(dialog.open).toHaveBeenCalledOnce();
			expect(dialogData()).toMatchObject({ name: educacao.name, count: 2, destinations: [mercado] });
			expectNoListRequest();
		});

		it('should show a fallback message when deleting fails without a detail', () => {
			failWithoutResponse(deleteEducacao());

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível excluir a categoria.', 'Fechar', {
				duration: 5000,
			});
			expectNoListRequest();
		});

		describe('when undoing fails', () => {
			async function undoDeletion() {
				deleteEducacao().flush(null, { status: 204, statusText: 'No Content' });
				await flushList([mercado]);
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
					'Não foi possível restaurar a categoria "Educação". O nome não pode ser vazio.',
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
					'Não foi possível restaurar a categoria "Educação".',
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
					'Não foi possível restaurar a categoria "Educação".',
					'Tentar de novo',
					{
						duration: 10000,
					},
				);
				expectNoListRequest();
			});
		});
	});

	describe('deleting a category with transactions', () => {
		beforeEach(() => flushList([mercado, educacao]));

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

			answerPreparation(mercado.id, 1234);

			expect(dialog.open).toHaveBeenCalledExactlyOnceWith(DeleteWithTransactionsDialog, expect.anything());
			expect(dialogData()).toEqual({
				noun: 'categoria',
				name: 'Mercado',
				count: 1234,
				destinations: [educacao],
				moveWarning: 'Os gastos por categoria dos relatórios mudam, também os de meses passados.',
				deleteWarning: 'Os saldos das contas e os relatórios mudam, também os de meses passados.',
				delete: expect.any(Function),
			});
		});

		it('should send the choice, reload the list and focus "Recarregar" (FR-031)', async () => {
			rowButton(0, 'Excluir').click();
			answerPreparation(mercado.id, 3);

			dialogData().delete({ moveTransactionsTo: educacao.id }).subscribe();
			const req = httpTesting.expectOne((request) => request.method === 'DELETE');
			expect(req.request.urlWithParams).toBe(`${baseUrl}/${mercado.id}?moveTransactionsTo=${educacao.id}`);
			req.flush(null, { status: 204, statusText: 'No Content' });
			closed.next(true);

			expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
				`Categoria excluída. Transações movidas para ${educacao.name}.`,
				undefined,
				{ duration: 3000 },
			);
			expect(document.activeElement).toBe(headerButton('Recarregar'));
			await flushList([educacao]);
			expect(column('name')).toEqual([educacao.name]);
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
				const reads = preparationRequests(mercado.id);

				headerButton('Recarregar')!.click();

				expectCancelled(reads);
				expect(dialog.open).not.toHaveBeenCalled();
				await flushList([mercado, educacao]);
			});

			it('should give it up when a change asked for in another page reloads the list (002 FR-048)', async () => {
				rowButton(0, 'Excluir').click();
				const reads = preparationRequests(mercado.id);

				TestBed.inject(LateChanges).notify();

				expectCancelled(reads);
				expect(dialog.open).not.toHaveBeenCalled();
				await flushList([mercado, educacao]);
			});

			it('should give it up when a row restored by an earlier "Desfazer" reloads the list', async () => {
				rowButton(1, 'Excluir').click();
				httpTesting.expectOne(`${baseUrl}/${educacao.id}`).flush(null, { status: 204, statusText: 'No Content' });
				await flushList([mercado]);
				snackBarAction.next();
				const restoration = httpTesting.expectOne({ method: 'POST', url: baseUrl });
				rowButton(0, 'Excluir').click();
				const reads = preparationRequests(mercado.id);

				restoration.flush(educacao, { status: 201, statusText: 'Created' });

				expectCancelled(reads);
				expect(dialog.open).not.toHaveBeenCalled();
				await flushList([mercado, educacao]);
			});

			it.each([
				['"Nova categoria"', () => button('Nova categoria').click()],
				['"Editar"', () => rowButton(1, 'Editar').click()],
			])('should give it up on %s, whose form opens alone', (_, act) => {
				rowButton(0, 'Excluir').click();
				const reads = preparationRequests(mercado.id);

				act();

				expectCancelled(reads);
				expect(dialog.open).toHaveBeenCalledOnce();
				expect(dialog.open).not.toHaveBeenCalledWith(DeleteWithTransactionsDialog, expect.anything());
			});
		});
	});

	describe('deleting, while in progress', () => {
		const pets = buildCategory({ id: 'pets', name: 'Pets', canDelete: true });
		const noContent = { status: 204, statusText: 'No Content' };

		beforeEach(() => flushList([mercado, educacao, pets]));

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

			const requests = deleteRequests(educacao.id);
			expect(requests).toHaveLength(1);

			requests[0].flush(null, noContent);
			await flushList([mercado, pets]);
		});

		it('should not send another DELETE after the deletion is accepted and before the list reloads', async () => {
			rowButton(1, 'Excluir').click();
			deleteRequests(educacao.id)[0].flush(null, noContent);
			const reload = expectList();
			fixture.detectChanges();

			rowButton(1, 'Excluir').click();

			expect(deleteRequests(educacao.id)).toHaveLength(0);
			expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('Categoria "Educação" excluída.', 'Desfazer', {
				duration: 10000,
			});
			reload.flush(page([mercado, pets]));
			await fixture.whenStable();
			expect(column('name')).toEqual(['Mercado', 'Pets']);
		});

		it('should disable "Excluir" and show a spinner in the row while it is being deleted', async () => {
			rowButton(1, 'Excluir').click();
			const request = deleteRequests(educacao.id)[0];
			fixture.detectChanges();

			expect(isDisabled(rowButton(1, 'Excluir'))).toBe(true);
			expect(rowSpinner(1)).not.toBeNull();

			request.flush(null, noContent);
			await flushList([mercado, pets]);
		});

		it('should keep "Excluir" of the other rows enabled, without a spinner, while a row is being deleted', async () => {
			rowButton(1, 'Excluir').click();
			const educacaoRequest = deleteRequests(educacao.id)[0];
			fixture.detectChanges();

			expect(isDisabled(rowButton(2, 'Excluir'))).toBe(false);
			expect(rowSpinner(2)).toBeNull();

			rowButton(2, 'Excluir').click();
			const petsRequests = deleteRequests(pets.id);
			expect(petsRequests).toHaveLength(1);

			educacaoRequest.flush(null, noContent);
			petsRequests[0].flush({ status: 500, detail: 'Recusada.' }, { status: 500, statusText: 'Server Error' });
			await flushList([mercado, pets]);
		});

		it('should enable "Excluir" again when the deletion is refused', async () => {
			rowButton(1, 'Excluir').click();
			deleteRequests(educacao.id)[0].flush(
				{ status: 500, detail: 'Ocorreu um erro interno.' },
				{ status: 500, statusText: 'Server Error' },
			);
			await fixture.whenStable();

			expect(isDisabled(rowButton(1, 'Excluir'))).toBe(false);
			expect(rowSpinner(1)).toBeNull();

			rowButton(1, 'Excluir').click();
			const again = deleteRequests(educacao.id);
			expect(again).toHaveLength(1);
			again[0].flush(null, noContent);
			await flushList([mercado, pets]);
		});

		it('should disable "Editar" while the row is being deleted', async () => {
			dialogReturns(undefined);
			rowButton(1, 'Excluir').click();
			const request = deleteRequests(educacao.id)[0];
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

			reload.flush(page([mercado, pets]));
			await fixture.whenStable();
		});

		describe('restoring', () => {
			async function undoDeletion() {
				rowButton(1, 'Excluir').click();
				deleteRequests(educacao.id)[0].flush(null, noContent);
				await flushList([mercado, pets]);
				expect(progressBar()).toBeNull();

				snackBarAction.next();
				return httpTesting.expectOne((req) => req.method === 'POST' && req.url === baseUrl);
			}

			it('should show that the restoration is in progress', async () => {
				const request = await undoDeletion();
				fixture.detectChanges();

				expect(progressBar()).not.toBeNull();
				expect(progressBar()!.getAttribute('aria-label')).toBe('Restaurando a categoria');

				request.flush({ ...educacao, id: 'educacao-2' }, { status: 201, statusText: 'Created' });
				await flushList([mercado, { ...educacao, id: 'educacao-2' }, pets]);
			});

			it('should hide the progress once the restoration is accepted', async () => {
				const request = await undoDeletion();

				request.flush({ ...educacao, id: 'educacao-2' }, { status: 201, statusText: 'Created' });
				const reload = expectList();
				fixture.detectChanges();
				expect(progressBar()).toBeNull();

				reload.flush(page([mercado, { ...educacao, id: 'educacao-2' }, pets]));
				await fixture.whenStable();
				expect(column('name')).toEqual(['Mercado', 'Educação', 'Pets']);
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
				deleteRequests(educacao.id)[0].flush(null, noContent);
				const firstReload = expectList();

				rowButton(2, 'Excluir').click();
				deleteRequests(pets.id)[0].flush(null, noContent);

				// The first answer would come from before the API saw Pets go, so it is dropped.
				const secondReload = expectList();
				fixture.detectChanges();

				expect(firstReload.cancelled).toBe(true);
				expect(secondReload).not.toBe(firstReload);
				expect(column('name')).toEqual(['Mercado', 'Educação', 'Pets']);
				expect(isDisabled(rowButton(1, 'Excluir'))).toBe(true);
				rowButton(1, 'Excluir').click();
				expect(deleteRequests(educacao.id)).toHaveLength(0);

				secondReload.flush(page([mercado]));
				await fixture.whenStable();
				expect(column('name')).toEqual(['Mercado']);
				expectNoListRequest();
			});

			it('should ask for the first batch once when a deletion is accepted while the filters load the list', async () => {
				rowButton(1, 'Excluir').click();
				const request = deleteRequests(educacao.id)[0];
				filters()!.filters.set({ name: 'e', withTransaction: '', month: null });
				const filtered = expectList();
				expect(filtered.request.params.get('name')).toBe('e');

				request.flush(null, noContent);
				await settle();
				const reload = expectList();
				expect(filtered.cancelled).toBe(true);
				expect(asked(reload)).toBe('name=e&orderBy=name&asc=true&page=1&pageSize=50');

				reload.flush(page([pets]));
				await fixture.whenStable();
				expect(column('name')).toEqual(['Pets']);
				expectNoListRequest();
			});
		});
	});

	describe('the end of the rows', () => {
		/** `count` categories, `c0`, `c1`... */
		function categories(count: number, from = 0) {
			return Array.from({ length: count }, (_, i) => buildCategory({ id: `c${from + i}`, name: `Categoria ${from + i}` }));
		}

		beforeEach(async () => {
			expectList().flush(page(categories(50), 120));
			await fixture.whenStable();
		});

		it('should show the 50 first rows and the total of the list (scenario 1)', () => {
			expect(column('name')).toHaveLength(50);
			expect(counter()).toBe('120 categorias');
			expectNoListRequest();
		});

		it('should ask for the next 50 once the end of the rows is in view, and add them (scenario 2)', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();

			const req = expectList();
			expect(asked(req)).toBe('orderBy=name&asc=true&page=2&pageSize=50');
			FakeIntersectionObserver.setVisible(false);
			req.flush(page(categories(50, 50), 120));
			await fixture.whenStable();

			expect(column('name')).toHaveLength(100);
			expectNoListRequest();
		});

		it('should stop asking after the last row', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();
			expectList().flush(page(categories(50, 50), 120));
			await settle();
			expectList().flush(page(categories(20, 100), 120));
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
			expect(element.textContent).toContain('Não foi possível carregar mais categorias.');
			expectNoListRequest();

			button('Tentar de novo').click();
			const retry = expectList();
			expect(asked(retry)).toBe('orderBy=name&asc=true&page=2&pageSize=50');
			FakeIntersectionObserver.setVisible(false);
			retry.flush(page(categories(50, 50), 120));
			await fixture.whenStable();
			expect(column('name')).toHaveLength(100);
		});

		it('should reload as many rows as are loaded, in pages of 100, when saving (scenario 5)', async () => {
			FakeIntersectionObserver.setVisible(true);
			await settle();
			FakeIntersectionObserver.setVisible(false);
			expectList().flush(page(categories(50, 50), 120));
			await fixture.whenStable();

			headerButton('Recarregar')!.click();
			const reload = listRequests();

			expect(reload.map(asked)).toEqual(['orderBy=name&asc=true&page=1&pageSize=100']);
			reload[0].flush(page(categories(100), 120));
			await fixture.whenStable();
			expect(column('name')).toHaveLength(100);
			expect(counter()).toBe('120 categorias');
		});
	});

	describe('the counter', () => {
		it('should say how many categories the list has, in the singular too (FR-021)', async () => {
			await flushList([mercado, educacao]);
			expect(counter()).toBe('2 categorias');

			headerButton('Recarregar')!.click();
			expectList().flush(page([mercado]));
			await fixture.whenStable();
			expect(counter()).toBe('1 categoria');
		});

		it('should keep the total while a reload loads', async () => {
			await flushList([mercado, educacao]);

			headerButton('Recarregar')!.click();
			const reload = expectList();
			fixture.detectChanges();

			expect(counter()).toBe('2 categorias');
			reload.flush(page([mercado, educacao]));
		});
	});

	describe('selecting', () => {
		beforeEach(() => flushList([mercado, educacao, salario]));

		it('should select a row with its checkbox, named after the category, and count it (scenario 7)', async () => {
			rowCheckbox('Educação').click();
			await fixture.whenStable();

			expect(rowCheckbox('Educação').checked).toBe(true);
			expect(counter()).toBe('3 categorias · 1 selecionada');
			expect(headerCheckbox().indeterminate).toBe(true);
			expectNoListRequest();
		});

		it('should select the loaded rows, then all of the list, then none, without asking the API (scenarios 8 to 10)', async () => {
			headerButton('Recarregar')!.click();
			expectList().flush(page([mercado, educacao, salario], 60));
			await fixture.whenStable();

			headerCheckbox().click();
			await fixture.whenStable();
			expect(counter()).toBe('60 categorias · 3 selecionadas');
			expect(headerCheckbox().indeterminate).toBe(true);

			headerCheckbox().click();
			await fixture.whenStable();
			expect(counter()).toBe('60 categorias · 60 selecionadas');
			expect(headerCheckbox().checked).toBe(true);

			headerCheckbox().click();
			await fixture.whenStable();
			expect(counter()).toBe('60 categorias');
			expectNoListRequest();
		});

		it('should select the whole list at once when it is all loaded (scenario 11)', async () => {
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar todas as 3');

			headerCheckbox().click();
			await fixture.whenStable();

			expect(counter()).toBe('3 categorias · 3 selecionadas');
			expect(headerCheckbox().checked).toBe(true);
		});

		it('should clear the selection when a filter changes (FR-025)', async () => {
			rowCheckbox('Mercado').click();
			await fixture.whenStable();

			filters()!.filters.set({ name: 'mer', withTransaction: '', month: null });
			expectList().flush(page([mercado]));
			await fixture.whenStable();

			expect(counter()).toBe('1 categoria');
			expect(rowCheckbox('Mercado').checked).toBe(false);
		});

		it('should clear the selection when the sort changes (FR-025)', async () => {
			rowCheckbox('Mercado').click();
			await fixture.whenStable();

			sortBy('Saldo');
			expectList().flush(page([salario, educacao, mercado]));
			await fixture.whenStable();

			expect(counter()).toBe('3 categorias');
			expect(rowCheckboxes().every((box) => !box.checked)).toBe(true);
		});

		it('should keep the selected rows that come back when the list reloads, and drop the others (FR-025)', async () => {
			rowCheckbox('Mercado').click();
			rowCheckbox('Educação').click();
			await fixture.whenStable();

			headerButton('Recarregar')!.click();
			expectList().flush(page([mercado, salario]));
			await fixture.whenStable();

			expect(counter()).toBe('2 categorias · 1 selecionada');
			expect(rowCheckbox('Mercado').checked).toBe(true);
			expect(rowCheckbox('Salário').checked).toBe(false);
		});

		it('should keep the selection after deleting another category', async () => {
			rowCheckbox('Mercado').click();
			await fixture.whenStable();

			rowButton(1, 'Excluir').click();
			httpTesting.expectOne(`${baseUrl}/${educacao.id}`).flush(null, { status: 204, statusText: 'No Content' });
			expectList().flush(page([mercado, salario]));
			await fixture.whenStable();

			expect(counter()).toBe('2 categorias · 1 selecionada');
			expect(rowCheckbox('Mercado').checked).toBe(true);
		});

		describe('what a reload does not bring', () => {
			async function reloadWith(categories: Category[], total = categories.length) {
				headerButton('Recarregar')!.click();
				expectList().flush(page(categories, total));
				await fixture.whenStable();
			}

			/** All of a list of 60 selected through the header, with 3 rows of it loaded. */
			async function selectAllOf60() {
				await reloadWith([mercado, educacao, salario], 60);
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
				await uncheck('Educação');

				await reloadWith([mercado, salario], 60);
				expect(counter()).toBe('60 categorias · 59 selecionadas');

				await reloadWith([mercado, educacao, salario], 60);
				expect(rowCheckbox('Educação').checked).toBe(false);
				expect(rowCheckbox('Mercado').checked).toBe(true);
			});

			it('should stop counting an unselected row once it is deleted here (FR-032)', async () => {
				await selectAllOf60();
				await uncheck('Educação');

				rowButton(1, 'Excluir').click();
				httpTesting.expectOne(`${baseUrl}/${educacao.id}`).flush(null, { status: 204, statusText: 'No Content' });
				expectList().flush(page([mercado, salario], 59));
				await fixture.whenStable();

				expect(counter()).toBe('59 categorias · 59 selecionadas');
			});

			it('should never count fewer than the marked rows on screen (FR-032)', async () => {
				await selectAllOf60();
				await uncheck('Educação', 'Salário');

				await reloadWith([mercado], 2);

				expect(counter()).toBe('2 categorias · 1 selecionada');
			});

			it('should only keep loaded rows selected one by one after a reload that failed and one that worked', async () => {
				await uncheck('Mercado', 'Salário');

				headerButton('Recarregar')!.click();
				expectList().flush(null, { status: 500, statusText: 'Server Error' });
				await fixture.whenStable();

				await reloadWith([mercado, educacao]);

				expect(counter()).toBe('2 categorias · 1 selecionada');
				expect(rowCheckbox('Mercado').checked).toBe(true);
			});
		});
	});

	describe('a change that ends after its page was left (002 FR-048)', () => {
		let landed: Mock<() => void>;

		beforeEach(async () => {
			landed = vi.fn<() => void>();
			TestBed.inject(LateChanges).landed.subscribe(landed);
			await flushList([educacao]);
		});

		it('should tell the open page of an undone deletion, asking for nothing (scenario 38)', async () => {
			rowButton(0, 'Excluir').click();
			httpTesting.expectOne(`${baseUrl}/${educacao.id}`).flush(null, { status: 204, statusText: 'No Content' });
			await flushList([]);
			fixture.destroy();

			snackBarAction.next();
			const request = httpTesting.expectOne((req) => req.method === 'POST' && req.url === baseUrl);
			expect(landed).not.toHaveBeenCalled();
			request.flush({ ...educacao, id: 'restaurada' }, { status: 201, statusText: 'Created' });

			expect(snackBar.open).toHaveBeenLastCalledWith('Categoria "Educação" restaurada.', undefined, { duration: 3000 });
			expect(landed).toHaveBeenCalledOnce();
			expectNoListRequest();
		});

		it('should tell the open page of a save accepted after leaving', () => {
			button('Nova categoria').click();
			dialog.open.mock.lastCall![1].data.save({ name: 'Nova', color: '#1E88E5' }).subscribe();
			const request = httpTesting.expectOne((req) => req.method === 'POST' && req.url === baseUrl);
			fixture.destroy();

			request.flush(educacao, { status: 201, statusText: 'Created' });

			expect(landed).toHaveBeenCalledOnce();
			expectNoListRequest();
		});

		it('should read the list again, once, when it is the open page, keeping what the user was doing (scenario 40)', async () => {
			const name = element.querySelector<HTMLInputElement>('app-categories-filters input')!;
			const row = element.querySelector('tr[mat-row]');
			name.focus();
			name.value = 'Nub';
			name.dispatchEvent(new Event('input'));
			TestBed.tick();

			TestBed.inject(LateChanges).notify();

			const req = expectList();
			expect(asked(req)).toBe('orderBy=name&asc=true&page=1&pageSize=100');
			req.flush(page([educacao, mercado]));
			await settle();
			TestBed.tick();
			expect(column('name')).toEqual([educacao.name, mercado.name]);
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
			fixture = TestBed.createComponent(CategoriesPage);
			element = fixture.nativeElement;
		}

		it('should open at the start and drop `page` and `pageSize` from the address (scenario 12)', async () => {
			await openAt('/?page=3&pageSize=25');

			const req = expectList();
			expect(asked(req)).toBe('orderBy=name&asc=true&page=1&pageSize=50');
			req.flush(page([mercado]));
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
			await openAt('/?withTransaction=false&month=2026-07&orderBy=transactionCount&asc=false');

			const req = expectList();
			expect(asked(req)).toBe(
				'withTransaction=false&dateRef=2026-07-01&orderBy=transactionCount&asc=false&page=1&pageSize=50',
			);
			req.flush(page([mercado]));
			await written();
			expect(element.querySelector<HTMLInputElement>('app-month-field input')!.value).toBe('07/2026');
			expect(listRequests()).toHaveLength(0);
		});

		it('should drop what is invalid from the address (007, FR-004)', async () => {
			await openAt('/?withTransaction=1&month=2026-7&orderBy=color&asc=true');

			const req = expectList();
			expect(asked(req)).toBe('orderBy=name&asc=true&page=1&pageSize=50');
			req.flush(page([mercado]));

			expect(await written()).toBe('/');
		});

		it('should keep the filters, the month and the sort in the address, but not the name (007, FR-003)', async () => {
			await flushList([mercado]);
			const filters = fixture.debugElement.query(By.directive(CategoriesFilters)).componentInstance.filters;

			filters.set({ name: 'merc', withTransaction: true, month: new Date(2026, 6, 1) });
			sortBy('Saldo');

			expect(await written()).toBe('/?withTransaction=true&month=2026-07&orderBy=balance&asc=false');
			expectList().flush(page([]));
		});

		it.each([
			'withTransaction=true',
			'withTransaction=false',
			'orderBy=name&asc=false',
			'orderBy=transactionCount&asc=true',
			'orderBy=balance&asc=true',
		])('should open with "%s", ask the API for it and keep it in the address (007, FR-003)', async (params) => {
			await openAt(`/?${params}`);

			const req = expectList();
			expect(asked(req)).toContain(params);
			req.flush(page([]));
			expect(await written()).toBe(`/?${params}`);
		});

		it('should empty the name when the address changes, and when the menu asks for the same one (007, FR-005)', async () => {
			await openAt('/?withTransaction=true');
			expectList().flush(page([]));
			await written();
			const name = element.querySelector<HTMLInputElement>('app-categories-filters input')!;
			async function search(text: string) {
				const { filters } = fixture.debugElement.query(By.directive(CategoriesFilters)).componentInstance;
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
				expect(asked(req)).toBe('orderBy=name&asc=true&page=1&pageSize=50');
				req.flush(page([]));
				await fixture.whenStable();
				expect(name.value).toBe('');
			}

			await TestBed.inject(Router).navigateByUrl('/');
			expect(listRequests()).toHaveLength(0);
		});
	});
});
