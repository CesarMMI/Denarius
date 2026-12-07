import { LiveAnnouncer } from '@angular/cdk/a11y';
import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { provideLocale } from '../../../core/providers/locale.providers';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { buildCategory } from '../../../shared/categories/category-fixture';
import { PagedList } from '../../../shared/paging/paged-list';
import { fakeFile, STATEMENT_CSV, statementWithRows } from '../../testing/csv-fixtures';
import { TransactionBatchDuplicates, TransactionBatchItem } from '../../types/transaction-batch';
import { ImportPage } from './import-page';

registerLocaleData(localePt);

const MERCADO_ID = '3f2a1c4e-0000-4000-8000-0000000000a1';
const SALARIO_ID = '3f2a1c4e-0000-4000-8000-0000000000a2';
const CORRENTE_ID = '7c1d2e3f-0000-4000-8000-0000000000c1';
const POUPANCA_ID = '7c1d2e3f-0000-4000-8000-0000000000c2';

/** A statement whose every line has an impossible date, so no line is valid. */
const INVALID_CSV = ['Data;Descrição;Valor', '31/02/2026;Erro;-1,00', '32/01/2026;Outro erro;-2,00'].join('\n');

describe('ImportPage', () => {
	const mercado = buildCategory({ id: MERCADO_ID, name: 'Mercado' });
	const salario = buildCategory({ id: SALARIO_ID, name: 'Salário' });
	const corrente = buildAccount({ id: CORRENTE_ID, name: 'Conta corrente' });
	const poupanca = buildAccount({ id: POUPANCA_ID, name: 'Poupança' });

	let fixture: ComponentFixture<ImportPage>;
	let element: HTMLElement;
	let httpTesting: HttpTestingController;
	let dialog: { open: ReturnType<typeof vi.fn> };
	let snackBar: { open: ReturnType<typeof vi.fn> };
	let announcer: { announce: ReturnType<typeof vi.fn> };
	let navigate: ReturnType<typeof vi.spyOn>;

	function create() {
		dialog = { open: vi.fn() };
		snackBar = { open: vi.fn() };
		dialog.open.mockReturnValue({ afterClosed: () => of(true) });
		announcer = { announce: vi.fn() };
		TestBed.configureTestingModule({
			providers: [
				provideLocale(),
				provideRouter([]),
				provideHttpClient(),
				provideHttpClientTesting(),
				{ provide: MatDialog, useValue: dialog },
				{ provide: MatSnackBar, useValue: snackBar },
				{ provide: LiveAnnouncer, useValue: announcer },
			],
		});
		httpTesting = TestBed.inject(HttpTestingController);
		navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
		fixture = TestBed.createComponent(ImportPage);
		element = fixture.nativeElement;
	}

	afterEach(() => httpTesting.verify());

	function page<T>(items: T[]): PagedList<T> {
		return { items, total: items.length };
	}

	function expectList(url: 'accounts' | 'categories'): TestRequest {
		TestBed.tick();
		return httpTesting.expectOne((req) => req.method === 'GET' && req.url === url);
	}

	async function load(accounts = [corrente, poupanca], categories = [mercado, salario]) {
		expectList('accounts').flush(page(accounts));
		expectList('categories').flush(page(categories));
		await fixture.whenStable();
	}

	function expectCheck(): TestRequest {
		TestBed.tick();
		return httpTesting.expectOne((req) => req.method === 'POST' && req.url === 'transactions/batch/duplicates');
	}

	function expectNoCheck() {
		TestBed.tick();
		httpTesting.expectNone((req) => req.method === 'POST' && req.url === 'transactions/batch/duplicates');
	}

	function fileInput() {
		return element.querySelector<HTMLInputElement>('input[type=file]')!;
	}

	/** Picks a file the way the browser does: the input gets the file and fires `change`. */
	async function chooseFile(content: string, name = 'extrato.csv') {
		const input = fileInput();
		Object.defineProperty(input, 'files', { configurable: true, value: [{ ...fakeFile(content), name }] });
		input.dispatchEvent(new Event('change'));
		// The reading is a promise chain: a timer runs after all of it.
		await new Promise((resolve) => setTimeout(resolve));
		fixture.detectChanges();
	}

	function field(label: string) {
		return Array.from(element.querySelectorAll('mat-form-field')).find(
			(candidate) => candidate.querySelector('mat-label')?.textContent?.trim() === label,
		)!;
	}

	function fieldValue(label: string) {
		return field(label).querySelector('.mat-mdc-select-value-text')?.textContent?.trim() ?? '';
	}

	/** Opens the select of the field and clicks the option, without a harness: a harness waits for the requests. */
	function choose(label: string, option: string) {
		field(label).querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
		fixture.detectChanges();
		const options = Array.from(document.querySelectorAll<HTMLElement>('mat-option'));
		options.find((candidate) => candidate.textContent?.trim() === option)!.click();
		fixture.detectChanges();
	}

	function button(text: string) {
		return Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find((candidate) =>
			candidate.textContent?.includes(text),
		);
	}

	function checkbox(line: number) {
		return element.querySelector<HTMLInputElement>(`input[aria-label="Importar a linha ${line}"]`)!;
	}

	function text() {
		return element.textContent ?? '';
	}

	function duplicates(...indexes: number[]): TransactionBatchDuplicates {
		return {
			duplicates: indexes.map((index) => ({ index, transactionId: 'x', description: 'Padaria Centro' })),
		};
	}

	/** Loads the lists, reads the statement and chooses the account: the state where the check is asked for. */
	async function readWithAccount() {
		create();
		await load();
		await chooseFile(STATEMENT_CSV);
		choose('Conta', 'Conta corrente');
	}

	describe('lists', () => {
		beforeEach(create);

		it('should title the page and show a progress bar until the lists load', async () => {
			fixture.detectChanges();

			expect(element.querySelector('h1')?.textContent).toBe('Importar transações');
			expect(element.querySelector('mat-progress-bar')).not.toBeNull();
			expect(button('Escolher arquivo')).toBeUndefined();

			await load();
			expect(element.querySelector('mat-progress-bar')).toBeNull();
			expect(button('Escolher arquivo')).toBeDefined();
		});

		it('should say when the lists fail and load them again', async () => {
			fixture.detectChanges();
			expectList('accounts').flush(null, { status: 500, statusText: 'Server Error' });
			expectList('categories').flush(page([mercado]));
			await fixture.whenStable();

			expect(text()).toContain('Não foi possível carregar as contas e as categorias.');
			button('Tentar de novo')!.click();
			await load();

			expect(text()).not.toContain('Não foi possível carregar as contas e as categorias.');
			expect(button('Escolher arquivo')).toBeDefined();
		});

		it('should ask for an account first when there is none, with a link to the accounts', async () => {
			await load([], [mercado]);

			expect(text()).toContain('Cadastre uma conta antes de importar.');
			expect(element.querySelector('a[href="/accounts"]')).not.toBeNull();
			expect(button('Escolher arquivo')).toBeUndefined();
		});

		it('should ask for a category first when there is none, with a link to the categories', async () => {
			await load([corrente], []);

			expect(text()).toContain('Cadastre uma categoria antes de importar.');
			expect(element.querySelector('a[href="/categories"]')).not.toBeNull();
			expect(button('Escolher arquivo')).toBeUndefined();
		});
	});

	describe('file', () => {
		beforeEach(async () => {
			create();
			await load();
		});

		it('should offer only the file choice, with a hidden CSV input, until a file is read', () => {
			expect(fileInput().accept).toBe('.csv,text/csv');
			expect(fileInput().hidden).toBe(true);
			expect(element.querySelector('app-import-mapping')).toBeNull();
			expect(element.querySelector('app-import-preview-table')).toBeNull();
			expect(text()).not.toContain('Categoria padrão');
		});

		it('should show the name of the file and, once read, the fields and the preview, with account and category empty', async () => {
			await chooseFile(STATEMENT_CSV, 'extrato-novembro.csv');

			expect(text()).toContain('extrato-novembro.csv');
			expect(element.querySelector('app-import-mapping')).not.toBeNull();
			expect(text()).toContain('PADARIA SÃO JOÃO');
			expect(fieldValue('Conta')).toBe('');
			expect(fieldValue('Categoria padrão')).toBe('');
		});

		it('should say why a file is refused, next to the field, and show nothing more', async () => {
			await chooseFile('só uma coluna', 'ruim.csv');

			expect(text()).toContain('ruim.csv');
			expect(element.querySelector('.file-error')?.textContent?.trim()).toBe(
				'O arquivo precisa ter ao menos duas colunas, a data e o valor.',
			);
			expect(element.querySelector('app-import-mapping')).toBeNull();
			expect(element.querySelector('app-import-preview-table')).toBeNull();
		});

		it('should treat a file that cannot be read as a refused one, with no name and no preview left', async () => {
			await chooseFile(STATEMENT_CSV, 'extrato.csv');
			const unreadable = { size: 10, name: 'sumiu.csv', arrayBuffer: () => Promise.reject(new Error('gone')) };
			Object.defineProperty(fileInput(), 'files', { configurable: true, value: [unreadable] });

			fileInput().dispatchEvent(new Event('change'));
			await new Promise((resolve) => setTimeout(resolve));
			fixture.detectChanges();

			expect(element.querySelector('.file-error')?.textContent?.trim()).toBe(
				'Não foi possível ler o arquivo. Escolha um arquivo CSV.',
			);
			expect(text()).not.toContain('sumiu.csv');
			expect(element.querySelector('app-import-mapping')).toBeNull();
			expect(element.querySelector('app-import-preview-table')).toBeNull();
		});

		it('should discard the preview when the next file is refused', async () => {
			await chooseFile(STATEMENT_CSV);
			await chooseFile('só uma coluna');

			expect(element.querySelector('app-import-preview-table')).toBeNull();
			expect(element.querySelector('.file-error')).not.toBeNull();
		});

		it('should clear the input after each choice, so the same file reads again', async () => {
			const input = fileInput();
			const setValue = vi.fn();
			Object.defineProperty(input, 'value', { configurable: true, get: () => '', set: setValue });

			await chooseFile(STATEMENT_CSV);
			await chooseFile(STATEMENT_CSV);

			expect(setValue).toHaveBeenCalledTimes(2);
			expect(setValue).toHaveBeenCalledWith('');
		});

		it('should drop the adjustments of the rows when the file is read again', async () => {
			await chooseFile(STATEMENT_CSV);
			checkbox(5).click();
			fixture.detectChanges();
			expect(checkbox(5).checked).toBe(false);

			await chooseFile(STATEMENT_CSV);

			expect(checkbox(5).checked).toBe(true);
		});
	});

	describe('checking duplicates', () => {
		it('should not check before an account is chosen', async () => {
			create();
			await load();
			await chooseFile(STATEMENT_CSV);

			expectNoCheck();
		});

		it('should check the valid rows once the account is chosen, and show the ones pointed as duplicates unselected', async () => {
			await readWithAccount();

			const request = expectCheck();
			expect(request.request.body).toEqual({
				items: [
					{ accountId: CORRENTE_ID, date: '2026-11-04T00:00:00.000Z', value: 1500 },
					{ accountId: CORRENTE_ID, date: '2026-11-05T00:00:00.000Z', value: -42.9 },
					{ accountId: CORRENTE_ID, date: '2026-11-06T00:00:00.000Z', value: 5000 },
				],
			});
			request.flush(duplicates(1));
			await fixture.whenStable();

			expect(checkbox(5).checked).toBe(false);
			expect(text()).toContain('Possível duplicada de: Padaria Centro');
			expect(checkbox(6).checked).toBe(true);
		});

		it('should lock the check boxes and say it is checking while the answer is pending', async () => {
			await readWithAccount();
			const request = expectCheck();
			fixture.detectChanges();

			expect(text()).toContain('Verificando possíveis duplicadas…');
			expect(checkbox(6).disabled).toBe(true);

			request.flush(duplicates());
			await fixture.whenStable();

			expect(text()).not.toContain('Verificando possíveis duplicadas…');
			expect(checkbox(6).disabled).toBe(false);
		});

		it('should check once more when the account changes, and ignore the answer of the previous one', async () => {
			await readWithAccount();
			const first = expectCheck();

			choose('Conta', 'Poupança');
			const second = expectCheck();

			expect(first.cancelled).toBe(true);
			expect(second.request.body.items[0].accountId).toBe(POUPANCA_ID);
			second.flush(duplicates(2));
			await fixture.whenStable();

			expect(checkbox(6).checked).toBe(false);
			expect(checkbox(5).checked).toBe(true);
		});

		it('should say when the check fails and check again on "Tentar de novo"', async () => {
			await readWithAccount();
			expectCheck().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			expect(text()).toContain('Não foi possível verificar as duplicadas.');

			button('Tentar de novo')!.click();
			expectCheck().flush(duplicates());
			await fixture.whenStable();

			expect(text()).not.toContain('Não foi possível verificar as duplicadas.');
			expect(checkbox(6).disabled).toBe(false);
		});

		it('should say there is no valid row, and not check, when every row is invalid', async () => {
			create();
			await load();
			await chooseFile(INVALID_CSV);
			choose('Conta', 'Conta corrente');

			expect(text()).toContain('Nenhuma linha válida para importar.');
			expectNoCheck();
		});
	});

	describe('changing the mapping', () => {
		it('should read the rows again, keeping the account and the default category, and check again', async () => {
			await readWithAccount();
			choose('Categoria padrão', 'Mercado');
			expectCheck().flush(duplicates());
			await fixture.whenStable();

			// In the other format no value of the statement is written right: no valid row is left.
			element.querySelector<HTMLElement>('mat-button-toggle[value="us"] button')!.click();
			fixture.detectChanges();
			expect(text()).toContain('Nenhuma linha válida para importar.');
			expectNoCheck();

			element.querySelector<HTMLElement>('mat-button-toggle[value="br"] button')!.click();
			fixture.detectChanges();
			expectCheck().flush(duplicates());
			await fixture.whenStable();

			expect(fieldValue('Conta')).toBe('Conta corrente');
			expect(fieldValue('Categoria padrão')).toBe('Mercado');
			expect(text()).not.toContain('Nenhuma linha válida para importar.');
		});
	});

	describe('importing', () => {
		const NBSP = new RegExp(String.fromCharCode(160), 'g');

		function importButton(label: string) {
			return button(label) as HTMLButtonElement;
		}

		/** The statement with the account and the default category chosen and the check answered with no duplicates. */
		async function readyToImport() {
			await readWithAccount();
			choose('Categoria padrão', 'Mercado');
			expectCheck().flush(duplicates());
			await fixture.whenStable();
		}

		/** Starts the import, which the dialog (a fake) confirms at once. */
		function startImport(label = 'Importar 2 transações') {
			importButton(label).click();
			fixture.detectChanges();
			return httpTesting.expectOne((req) => req.method === 'POST' && req.url === 'transactions/batch');
		}

		it('should only enable the import with an account, a default category, a finished check and a selected row', async () => {
			create();
			await load();
			await chooseFile(STATEMENT_CSV);
			expect(importButton('Importar 2 transações').disabled).toBe(true);

			choose('Conta', 'Conta corrente');
			choose('Categoria padrão', 'Mercado');
			fixture.detectChanges();
			const request = expectCheck();
			expect(importButton('Importar 2 transações').disabled).toBe(true);

			request.flush(duplicates());
			await fixture.whenStable();
			expect(importButton('Importar 2 transações').disabled).toBe(false);

			checkbox(5).click();
			checkbox(6).click();
			fixture.detectChanges();
			expect(importButton('Importar 0 transações').disabled).toBe(true);
		});

		it('should keep the import disabled without a default category', async () => {
			await readWithAccount();
			expectCheck().flush(duplicates());
			await fixture.whenStable();

			expect(importButton('Importar 2 transações').disabled).toBe(true);
		});

		it('should keep the import disabled when the check fails', async () => {
			await readWithAccount();
			choose('Categoria padrão', 'Mercado');
			expectCheck().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			expect(importButton('Importar 2 transações').disabled).toBe(true);
		});

		it('should say "Importar 1 transação" for a single row', async () => {
			await readyToImport();
			checkbox(5).click();
			fixture.detectChanges();

			expect(importButton('Importar 1 transação').disabled).toBe(false);
		});

		it('should ask for confirmation with the account and the totals, and send nothing if it is cancelled', async () => {
			await readyToImport();
			dialog.open.mockReturnValue({ afterClosed: () => of(false) });

			importButton('Importar 2 transações').click();

			const { data } = dialog.open.mock.calls[0][1];
			expect(data.title).toBe('Importar 2 transações na conta Conta corrente?');
			expect(data.message.replace(NBSP, ' ')).toBe('Entradas: R$ 5.000,00. Saídas: R$ 42,90.');
			expect(data.confirmLabel).toBe('Importar');
			httpTesting.expectNone('transactions/batch');
		});

		it('should word the confirmation for a single row in the singular', async () => {
			await readyToImport();
			checkbox(5).click();
			fixture.detectChanges();
			dialog.open.mockReturnValue({ afterClosed: () => of(false) });

			importButton('Importar 1 transação').click();

			expect(dialog.open.mock.calls[0][1].data.title).toBe('Importar 1 transação na conta Conta corrente?');
		});

		it('should send the selected rows, in the file order, with their date, description, value, category and account', async () => {
			await readyToImport();

			const request = startImport();

			const items: TransactionBatchItem[] = [
				{
					description: 'PADARIA SÃO JOÃO',
					date: '2026-11-05T00:00:00.000Z',
					value: -42.9,
					categoryId: MERCADO_ID,
					accountId: CORRENTE_ID,
				},
				{
					description: 'SALÁRIO',
					date: '2026-11-06T00:00:00.000Z',
					value: 5000,
					categoryId: MERCADO_ID,
					accountId: CORRENTE_ID,
				},
			];
			expect(request.request.body).toEqual({ items });
			request.flush({ created: 2 });
		});

		it('should lock the page, and show a spinner on the button, while the import is sent', async () => {
			await readyToImport();

			const request = startImport();

			expect(importButton('Importar 2 transações').disabled).toBe(true);
			expect(importButton('Importar 2 transações').querySelector('mat-progress-spinner')).not.toBeNull();
			expect(button('Cancelar')!.disabled).toBe(true);
			expect(button('Escolher arquivo')!.disabled).toBe(true);
			expect(checkbox(6).disabled).toBe(true);
			for (const label of ['Linha do cabeçalho', 'Conta', 'Categoria padrão']) {
				expect(field(label).querySelector('mat-select')!.getAttribute('aria-disabled')).toBe('true');
			}
			request.flush({ created: 2 });
		});

		it('should say what was imported and go to the transactions of the account', async () => {
			await readyToImport();

			startImport().flush({ created: 2 });

			expect(snackBar.open).toHaveBeenCalledWith('2 transações importadas.', undefined, { duration: 3000 });
			expect(navigate).toHaveBeenCalledWith(['/transactions'], { queryParams: { accountId: CORRENTE_ID } });
		});

		it('should write quantities above 999 in the pt-BR way: on the button, in the confirmation and in the snackbar', async () => {
			create();
			await load();
			await chooseFile(statementWithRows(2000));
			choose('Conta', 'Conta corrente');
			choose('Categoria padrão', 'Mercado');
			expectCheck().flush(duplicates());
			await fixture.whenStable();

			expect(importButton('Importar 2.000 transações').disabled).toBe(false);
			const request = startImport('Importar 2.000 transações');

			expect(dialog.open.mock.calls[0][1].data.title).toBe('Importar 2.000 transações na conta Conta corrente?');
			request.flush({ created: 2000 });
			expect(snackBar.open).toHaveBeenCalledWith('2.000 transações importadas.', undefined, { duration: 3000 });
		});

		it('should say "1 transação importada." for a single row', async () => {
			await readyToImport();
			checkbox(5).click();
			fixture.detectChanges();

			startImport('Importar 1 transação').flush({ created: 1 });

			expect(snackBar.open).toHaveBeenCalledWith('1 transação importada.', undefined, { duration: 3000 });
		});

		it('should show the reasons of the API on the rows, keep the preview and explain in a snackbar', async () => {
			await readyToImport();

			startImport().flush(
				{ detail: 'Algumas transações são inválidas.', errors: { 'items[0]': ['Categoria inexistente'] } },
				{ status: 400, statusText: 'Bad Request' },
			);
			fixture.detectChanges();

			expect(text()).toContain('Categoria inexistente');
			expect(snackBar.open).toHaveBeenCalledWith('Algumas transações são inválidas.', 'Fechar', { duration: 5000 });
			expect(navigate).not.toHaveBeenCalled();
			expectNoCheck();
			expect(importButton('Importar 2 transações').disabled).toBe(false);
			expect(checkbox(6).disabled).toBe(false);
		});

		it('should drop the reasons of the API when the import is tried again', async () => {
			await readyToImport();
			startImport().flush(
				{ detail: 'Inválido.', errors: { 'items[0]': ['Categoria inexistente'] } },
				{ status: 400, statusText: 'Bad Request' },
			);
			fixture.detectChanges();

			const request = startImport();

			expect(text()).not.toContain('Categoria inexistente');
			request.flush({ created: 2 });
		});

		it('should show the message of the API on any other failure, check again and only then allow another import', async () => {
			await readyToImport();

			startImport().flush({ detail: 'Muito grande.' }, { status: 413, statusText: 'Payload Too Large' });
			fixture.detectChanges();

			expect(snackBar.open).toHaveBeenCalledWith('Muito grande.', 'Fechar', { duration: 5000 });
			const check = expectCheck();
			expect(importButton('Importar 2 transações').disabled).toBe(true);
			check.flush(duplicates());
			await fixture.whenStable();
			expect(importButton('Importar 2 transações').disabled).toBe(false);
		});

		it('should use a generic message when the API gives none', async () => {
			await readyToImport();

			startImport().flush(null, { status: 500, statusText: 'Server Error' });
			fixture.detectChanges();

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível importar as transações.', 'Fechar', {
				duration: 5000,
			});
			expectCheck().flush(duplicates());
		});

		it('should announce the check and the import to screen readers', async () => {
			await readyToImport();
			expect(announcer.announce).toHaveBeenCalledWith('Verificando possíveis duplicadas…');

			startImport().flush({ created: 2 });

			expect(announcer.announce).toHaveBeenCalledWith('Importando as transações…');
		});

		it('should keep the content of the file out of the browser storage', async () => {
			const setItem = vi.spyOn(Storage.prototype, 'setItem');
			await readyToImport();
			startImport().flush({ created: 2 });

			expect(setItem).not.toHaveBeenCalled();
			expect(localStorage.length).toBe(0);
			expect(sessionStorage.length).toBe(0);
			setItem.mockRestore();
		});
	});

	describe('leaving', () => {
		function unload() {
			const event = new Event('beforeunload', { cancelable: true });
			window.dispatchEvent(event);
			return event.defaultPrevented;
		}

		it('should have no import to discard until a file is read', async () => {
			create();
			await load();

			expect(fixture.componentInstance.hasPendingImport()).toBe(false);
			expect(unload()).toBe(false);
		});

		it('should warn before the tab closes or reloads while a preview is on screen', async () => {
			create();
			await load();
			await chooseFile(STATEMENT_CSV);

			expect(fixture.componentInstance.hasPendingImport()).toBe(true);
			expect(unload()).toBe(true);
		});

		it('should not warn once the import is registered', async () => {
			await readWithAccount();
			choose('Categoria padrão', 'Mercado');
			expectCheck().flush(duplicates());
			await fixture.whenStable();
			button('Importar 2 transações')!.click();
			httpTesting.expectOne('transactions/batch').flush({ created: 2 });

			expect(fixture.componentInstance.hasPendingImport()).toBe(false);
			expect(unload()).toBe(false);
		});

		it('should go to the transactions on "Cancelar"', async () => {
			create();
			await load();
			const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

			button('Cancelar')!.click();

			expect(navigateByUrl).toHaveBeenCalledWith('/transactions');
		});
	});
});
