import { LiveAnnouncer } from '@angular/cdk/a11y';
import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Navigation, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { provideLocale } from '../../../core/providers/locale.providers';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { buildCategory } from '../../../shared/categories/category-fixture';
import { PagedList } from '../../../shared/paging/paged-list';
import { ConfirmDialog } from '../../components/confirm-dialog/confirm-dialog';
import { LayoutDialog, LayoutDialogData } from '../../components/layout-dialog/layout-dialog';
import {
	buildImportLayout,
	buildImportPreviewLine,
	buildImportReading,
	buildReadingWithoutDescription,
} from '../../testing/import-fixtures';
import { ImportLayout, ImportLayoutInput, ImportReading } from '../../types/import-layout';
import { ImportPreviewLine } from '../../types/import-preview-response';
import { TransactionBatchItem } from '../../types/transaction-batch';
import { ImportPage } from './import-page';

registerLocaleData(localePt);

const MERCADO_ID = '3f2a1c4e-0000-4000-8000-0000000000a1';
const SALARIO_ID = '3f2a1c4e-0000-4000-8000-0000000000a2';
const CORRENTE_ID = '7c1d2e3f-0000-4000-8000-0000000000c1';
const POUPANCA_ID = '7c1d2e3f-0000-4000-8000-0000000000c2';
const EXCLUIDA_ID = '7c1d2e3f-0000-4000-8000-0000000000ff';

const STATEMENT = [
	'04/11/2026;SALDO ANTERIOR;1.500,00',
	'05/11/2026;PADARIA SÃO JOÃO;-42,90',
	'06/11/2026;SALÁRIO;5.000,00',
].join('\r\n');

const LIST_URLS = { accounts: 'accounts', categories: 'categories', layouts: 'imports/layouts' } as const;

describe('ImportPage', () => {
	const mercado = buildCategory({ id: MERCADO_ID, name: 'Mercado' });
	const salario = buildCategory({ id: SALARIO_ID, name: 'Salário' });
	const corrente = buildAccount({ id: CORRENTE_ID, name: 'Conta corrente' });
	const poupanca = buildAccount({ id: POUPANCA_ID, name: 'Poupança' });
	/** A layout with both defaults, and a reading that is not the initial one. */
	const nubank = buildImportLayout({
		id: 'nubank',
		name: 'Nubank',
		defaultAccountId: CORRENTE_ID,
		defaultCategoryId: MERCADO_ID,
		reading: buildImportReading({ invertSign: true, skippedLines: 2 }),
	});
	/** A layout with no default account or category. */
	const itau = buildImportLayout({
		id: 'itau',
		name: 'Itaú',
		reading: buildImportReading({ delimitedText: { separator: ',', columnCount: 3 }, hasHeader: true }),
	});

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

	afterEach(() => {
		vi.useRealTimers();
		try {
			httpTesting.verify();
		} finally {
			// A request left open must not leak the module into the next test.
			TestBed.resetTestingModule();
		}
	});

	function page<T>(items: T[]): PagedList<T> {
		return { items, total: items.length };
	}

	function expectList(list: keyof typeof LIST_URLS): TestRequest {
		TestBed.tick();
		return httpTesting.expectOne((req) => req.method === 'GET' && req.url === LIST_URLS[list]);
	}

	async function load(accounts = [corrente, poupanca], categories = [mercado, salario], layouts: ImportLayout[] = []) {
		expectList('accounts').flush(page(accounts));
		expectList('categories').flush(page(categories));
		expectList('layouts').flush(page(layouts));
		await fixture.whenStable();
	}

	/** The lines of the statement as the API reads them: a balance line, an expense and an income. */
	function apiLines(overrides: Record<number, Partial<ImportPreviewLine>> = {}): ImportPreviewLine[] {
		return [
			buildImportPreviewLine({
				line: 1,
				date: '2026-11-04',
				description: 'SALDO ANTERIOR',
				value: 1500,
				looksLikeBalance: true,
				...overrides[1],
			}),
			buildImportPreviewLine({
				line: 2,
				date: '2026-11-05',
				description: 'PADARIA SÃO JOÃO',
				value: -42.9,
				...overrides[2],
			}),
			buildImportPreviewLine({
				line: 3,
				date: '2026-11-06',
				description: 'SALÁRIO',
				value: 5000,
				...overrides[3],
			}),
		];
	}

	const PADARIA = { transactionId: 't1', description: 'Padaria Centro' };

	function expectRead(): TestRequest {
		TestBed.tick();
		return httpTesting.expectOne((req) => req.method === 'POST' && req.url === 'imports/preview');
	}

	function expectNoRead() {
		TestBed.tick();
		httpTesting.expectNone((req) => req.method === 'POST' && req.url === 'imports/preview');
	}

	/** What a read sent: the file, the reading and the account. */
	function sent(request: TestRequest) {
		const body = request.request.body as FormData;
		return {
			file: body.get('file') as File,
			reading: JSON.parse(body.get('reading') as string) as ImportReading,
			accountId: body.get('accountId') as string | null,
			parts: [...body.keys()].sort(),
		};
	}

	function flushLines(request: TestRequest, lines = apiLines()) {
		request.flush({ lines });
	}

	function fileInput() {
		return element.querySelector<HTMLInputElement>('input[type=file]')!;
	}

	function fileOf(content: string | Uint8Array, name: string) {
		const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
		const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
		const file = new File([buffer], name);
		Object.defineProperty(file, 'arrayBuffer', { value: () => Promise.resolve(buffer.slice(0)) });
		return file;
	}

	/** Picks a file the way the browser does: the input gets the file and fires `change`. */
	async function chooseFile(content: string | Uint8Array = STATEMENT, name = 'extrato.txt') {
		const input = fileInput();
		Object.defineProperty(input, 'files', { configurable: true, value: [fileOf(content, name)] });
		input.dispatchEvent(new Event('change'));
		// The reading of the start is a promise chain: a timer runs after all of it.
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

	/** The fields of "Arquivo" get a value the page changed only after a microtask: that is how `ngModel` writes it. */
	async function fieldsWritten() {
		await Promise.resolve();
		fixture.detectChanges();
	}

	/** Opens the select of the field and clicks the option, without a harness: a harness waits for the requests. */
	function choose(label: string, option: string) {
		field(label).querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
		fixture.detectChanges();
		const options = Array.from(document.querySelectorAll<HTMLElement>('mat-option'));
		options.find((candidate) => candidate.textContent?.trim() === option)!.click();
		fixture.detectChanges();
	}

	/** The options of a select, in order. */
	function optionsOf(label: string) {
		field(label).querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
		fixture.detectChanges();
		const texts = Array.from(document.querySelectorAll<HTMLElement>('mat-option')).map((option) =>
			option.textContent?.trim(),
		);
		document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
		fixture.detectChanges();
		return texts;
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

	/** Marks or unmarks "Inverter o sinal dos valores": a change of the definition, as the person makes it. */
	function toggleInvert() {
		const box = Array.from(element.querySelectorAll('mat-checkbox')).find((candidate) =>
			candidate.textContent?.includes('Inverter o sinal dos valores'),
		)!;
		box.querySelector<HTMLInputElement>('input')!.click();
		fixture.detectChanges();
	}

	function typeNumber(label: string, value: string) {
		const input = field(label).querySelector<HTMLInputElement>('input')!;
		input.value = value;
		input.dispatchEvent(new Event('input'));
		fixture.detectChanges();
	}

	function definitionOpen() {
		return element.querySelector('mat-expansion-panel')?.classList.contains('mat-expanded') ?? false;
	}

	/** The name of a step, at the top. */
	function stepName(name: string) {
		return Array.from(element.querySelectorAll<HTMLElement>('mat-step-header')).find(
			(candidate) => candidate.querySelector('.mat-step-label')?.textContent?.trim() === name,
		)!;
	}

	function openStepName() {
		return element.querySelector('mat-step-header[aria-selected="true"] .mat-step-label')?.textContent?.trim();
	}

	/** The content of a step, open or not. */
	function stepContent(name: string) {
		return element.querySelector<HTMLElement>(`#${stepName(name).getAttribute('aria-controls')}`)!;
	}

	/** A button of the step that is open: "Avançar" and "Voltar" are in two steps each. */
	function stepButton(label: string) {
		return Array.from(stepContent(openStepName()!).querySelectorAll('button')).find((candidate) =>
			candidate.textContent?.includes(label),
		)!;
	}

	function advance() {
		stepButton('Avançar').click();
		fixture.detectChanges();
	}

	function back() {
		stepButton('Voltar').click();
		fixture.detectChanges();
	}

	function goByName(name: string) {
		stepName(name).click();
		fixture.detectChanges();
	}

	/** Loads the lists, chooses the statement and "Nova definição" and answers the read: a preview with no account. */
	async function readNewDefinition(layouts: ImportLayout[] = []) {
		create();
		await load(undefined, undefined, layouts);
		await chooseFile();
		if (layouts.length) choose('Layout', 'Nova definição');
		flushLines(expectRead());
		await fixture.whenStable();
	}

	/** The state of the four actions of SC-008: the statement and the layout "Nubank", with its account and category. */
	async function readWithNubank() {
		create();
		await load(undefined, undefined, [nubank, itau]);
		await chooseFile();
		choose('Layout', 'Nubank');
		flushLines(expectRead());
		await fixture.whenStable();
	}

	describe('lists and the Layout field', () => {
		beforeEach(create);

		it('should title the page and show a progress bar until the accounts, categories and layouts load', async () => {
			fixture.detectChanges();

			expect(element.querySelector('h1')?.textContent).toBe('Importar transações');
			expect(element.querySelector('mat-progress-bar')).not.toBeNull();
			expect(button('Escolher arquivo')).toBeUndefined();

			await load();
			expect(element.querySelector('mat-progress-bar')).toBeNull();
			expect(button('Escolher arquivo')).toBeDefined();
		});

		it('should load the layouts through every page, 100 at a time, along with the accounts and the categories', async () => {
			fixture.detectChanges();
			TestBed.tick();
			const layoutsRequest = httpTesting.expectOne((req) => req.url === 'imports/layouts');
			expect(layoutsRequest.request.params.toString()).toBe('page=1&pageSize=100');
			layoutsRequest.flush(page([]));
			expectList('accounts').flush(page([corrente]));
			expectList('categories').flush(page([mercado]));
			await fixture.whenStable();
		});

		it.each(['accounts', 'categories', 'layouts'] as const)(
			'should say when the %s fail and load the three lists again',
			async (failing) => {
				fixture.detectChanges();
				const answers = { accounts: page([corrente]), categories: page([mercado]), layouts: page([]) };
				for (const list of ['accounts', 'categories', 'layouts'] as const) {
					if (list === failing) expectList(list).flush(null, { status: 500, statusText: 'Server Error' });
					else expectList(list).flush(answers[list]);
				}
				await fixture.whenStable();

				expect(text()).toContain('Não foi possível carregar as contas, as categorias e os layouts.');
				button('Tentar de novo')!.click();
				await load();

				expect(text()).not.toContain('Não foi possível carregar');
				expect(button('Escolher arquivo')).toBeDefined();
			},
		);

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

		it('should offer "Nova definição" and the saved layouts in the order of the API, with the field empty', async () => {
			await load(undefined, undefined, [nubank, itau]);

			expect(fieldValue('Layout')).toBe('');
			expect(optionsOf('Layout')).toEqual(['Nova definição', 'Nubank', 'Itaú']);
		});

		it('should start the field in "Nova definição" when there are no saved layouts', async () => {
			await load();

			expect(fieldValue('Layout')).toBe('Nova definição');
			expect(optionsOf('Layout')).toEqual(['Nova definição']);
		});
	});

	describe('file', () => {
		beforeEach(async () => {
			create();
			await load();
		});

		it('should offer .csv and .txt files through a hidden input, and no definition or preview before a file', () => {
			expect(fileInput().accept).toBe('.csv,.txt');
			expect(fileInput().hidden).toBe(true);
			expect(element.querySelector('app-reading-form')).toBeNull();
			expect(element.querySelector('app-file-start')).toBeNull();
			expect(element.querySelector('app-import-preview-table')).toBeNull();
		});

		it('should show the name of the file and its start, numbered, with the accessible name "Início do arquivo"', async () => {
			await chooseFile(STATEMENT, 'extrato-novembro.txt');
			expectRead().flush({ lines: [] });

			expect(text()).toContain('extrato-novembro.txt');
			const start = element.querySelector('ol[aria-label="Início do arquivo"]')!;
			const lines = Array.from(start.querySelectorAll('li')).map(
				(li) => `${li.querySelector('.number')?.textContent} ${li.querySelector('.text')?.textContent}`,
			);
			expect(lines).toEqual([
				'1 04/11/2026;SALDO ANTERIOR;1.500,00',
				'2 05/11/2026;PADARIA SÃO JOÃO;-42,90',
				'3 06/11/2026;SALÁRIO;5.000,00',
			]);
		});

		it('should show the definition with the preview, with the account and the default category empty', async () => {
			await chooseFile();
			flushLines(expectRead());
			await fixture.whenStable();

			expect(element.querySelector('app-reading-form')).not.toBeNull();
			expect(text()).toContain('PADARIA SÃO JOÃO');
			expect(fieldValue('Conta')).toBe('');
			expect(fieldValue('Categoria padrão')).toBe('');
		});

		it('should refuse a file above 5 MB at once, without sending it, and drop the previous file, start and preview', async () => {
			await chooseFile();
			flushLines(expectRead());
			await fixture.whenStable();
			const input = fileInput();
			const big = fileOf('x', 'enorme.txt');
			Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 + 1 });
			Object.defineProperty(input, 'files', { configurable: true, value: [big] });

			input.dispatchEvent(new Event('change'));
			await new Promise((resolve) => setTimeout(resolve));
			fixture.detectChanges();

			expect(element.querySelector('.file-error')?.textContent?.trim()).toBe('O arquivo passa de 5 MB.');
			expectNoRead();
			expect(element.querySelector('app-file-start')).toBeNull();
			expect(element.querySelector('app-import-preview-table')).toBeNull();
			expect(element.querySelector('app-reading-form')).toBeNull();
			expect(fieldValue('Layout')).toBe('Nova definição');
		});

		it('should accept a file of exactly 5 MB', async () => {
			const input = fileInput();
			const exact = fileOf('x', 'justo.txt');
			Object.defineProperty(exact, 'size', { value: 5 * 1024 * 1024 });
			Object.defineProperty(input, 'files', { configurable: true, value: [exact] });

			input.dispatchEvent(new Event('change'));
			await new Promise((resolve) => setTimeout(resolve));
			fixture.detectChanges();

			expect(element.querySelector('.file-error')).toBeNull();
			expectRead().flush({ lines: [] });
		});

		it('should keep the layout and the definition when a file is refused', async () => {
			await chooseFile();
			flushLines(expectRead());
			toggleInvert();
			const input = fileInput();
			const big = fileOf('x', 'enorme.txt');
			Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
			Object.defineProperty(input, 'files', { configurable: true, value: [big] });
			input.dispatchEvent(new Event('change'));
			await new Promise((resolve) => setTimeout(resolve));
			fixture.detectChanges();
			await chooseFile();

			const read = expectRead();
			expect(sent(read).reading.invertSign).toBe(true);
			read.flush({ lines: [] });
		});

		it('should treat a file that cannot be read as a refused one, with no name and nothing else left', async () => {
			await chooseFile();
			flushLines(expectRead());
			await fixture.whenStable();
			const unreadable = new File(['x'], 'sumiu.txt');
			Object.defineProperty(unreadable, 'arrayBuffer', { value: () => Promise.reject(new Error('gone')) });
			Object.defineProperty(fileInput(), 'files', { configurable: true, value: [unreadable] });

			fileInput().dispatchEvent(new Event('change'));
			await new Promise((resolve) => setTimeout(resolve));
			fixture.detectChanges();

			expect(element.querySelector('.file-error')?.textContent?.trim()).toBe('Não foi possível ler o arquivo.');
			expect(text()).not.toContain('sumiu.txt');
			expect(element.querySelector('app-file-start')).toBeNull();
			expect(element.querySelector('app-import-preview-table')).toBeNull();
			expectNoRead();
		});

		it('should clear the input after each choice, so the same file reads again', async () => {
			const input = fileInput();
			const setValue = vi.fn();
			Object.defineProperty(input, 'value', { configurable: true, get: () => '', set: setValue });

			await chooseFile();
			expectRead().flush({ lines: [] });
			await chooseFile();
			expectRead().flush({ lines: [] });

			expect(setValue).toHaveBeenCalledTimes(2);
			expect(setValue).toHaveBeenCalledWith('');
		});

		it('should read the file again, with the layout and the definition in use, and drop the adjustments of the rows', async () => {
			await chooseFile();
			flushLines(expectRead());
			await fixture.whenStable();
			checkbox(2).click();
			fixture.detectChanges();
			expect(checkbox(2).checked).toBe(false);

			await chooseFile();
			const read = expectRead();
			expect(sent(read).reading).toEqual(buildImportReading());
			flushLines(read);
			await fixture.whenStable();

			expect(checkbox(2).checked).toBe(true);
		});

		it('should send the file to the API only in the read, as one file part with the reading', async () => {
			await chooseFile(STATEMENT, 'extrato.txt');

			const read = expectRead();
			expect(sent(read).parts).toEqual(['file', 'reading']);
			expect(sent(read).file.name).toBe('extrato.txt');
			expect(sent(read).accountId).toBeNull();
			read.flush({ lines: [] });
		});

		it('should not show the start of a file with control characters, and still read it in the API', async () => {
			await chooseFile(Uint8Array.of(0x50, 0x4b, 0x03, 0x04, 0x00, 0x01), 'planilha.txt');

			expect(element.querySelector('app-file-start')).toBeNull();
			const read = expectRead();
			read.flush({ detail: 'O arquivo não é um texto legível.' }, { status: 400, statusText: 'Bad Request' });
			fixture.detectChanges();

			expect(text()).toContain('O arquivo não é um texto legível.');
			expect(element.querySelector('app-file-start')).toBeNull();
		});
	});

	describe('first import with a new definition', () => {
		it('should open the definition with the initial values and read the file at once, with no account', async () => {
			create();
			await load();
			await chooseFile();

			expect(definitionOpen()).toBe(true);
			expect(fieldValue('Separador')).toBe('Ponto e vírgula');
			expect(fieldValue('Coluna da data')).toBe('1');
			expect(fieldValue('Coluna da descrição')).toBe('2');
			expect(fieldValue('Coluna do valor')).toBe('3');
			const read = expectRead();
			expect(sent(read).reading).toEqual(buildImportReading());
			expect(sent(read).accountId).toBeNull();
			flushLines(read);
			await fixture.whenStable();

			expect(text()).toContain('SALÁRIO');
			expect(element.querySelectorAll('tr[mat-row]')).toHaveLength(3);
		});

		it('should say it is reading the file, in place of the preview, until the API answers', async () => {
			create();
			await load();
			await chooseFile();
			const read = expectRead();
			fixture.detectChanges();

			expect(text()).toContain('Lendo o arquivo…');
			expect(element.querySelector('app-import-preview-table')).toBeNull();

			flushLines(read);
			await fixture.whenStable();
			expect(text()).not.toContain('Lendo o arquivo…');
		});

		it('should keep the filter and go back to the first page when the file is read again', async () => {
			create();
			await load();
			await chooseFile();
			const lines = Array.from({ length: 120 }, (_, index) =>
				buildImportPreviewLine({ line: index + 1, description: `Item ${index + 1}`, value: -1 }),
			);
			flushLines(expectRead(), lines);
			await fixture.whenStable();
			element.querySelector<HTMLElement>('mat-button-toggle[value="selected"] button')!.click();
			fixture.detectChanges();
			element.querySelector<HTMLElement>('.mat-mdc-paginator-navigation-next')!.click();
			fixture.detectChanges();
			expect(checkbox(1)).toBeNull();
			expect(checkbox(51)).not.toBeNull();

			await chooseFile();
			flushLines(expectRead(), lines);
			await fixture.whenStable();

			expect(checkbox(1)).not.toBeNull();
			expect(checkbox(51)).toBeNull();
			expect(element.querySelector('mat-button-toggle[value="selected"]')!.classList).toContain(
				'mat-button-toggle-checked',
			);
		});

		it('should show what the API gives for each line: the day, the balance warning and the reason of an invalid line', async () => {
			create();
			await load();
			await chooseFile();
			flushLines(
				expectRead(),
				apiLines({ 2: { error: 'Linha incompleta.', date: null, description: null, value: null } }),
			);
			await fixture.whenStable();

			expect(text()).toContain('04/11/2026');
			expect(text()).toContain('Parece uma linha de saldo');
			expect(text()).toContain('Linha incompleta.');
			expect(checkbox(2).checked).toBe(false);
			expect(checkbox(2).disabled).toBe(true);
			expect(text()).toContain('Inválidas (1)');
		});
	});

	describe('choosing a layout', () => {
		it('should ask for the layout, and read nothing, while the Layout field is empty', async () => {
			create();
			await load(undefined, undefined, [nubank]);
			await chooseFile();
			advance();

			expect(field('Layout').textContent).toContain('Informe o layout.');
			expect(element.querySelector('ol[aria-label="Início do arquivo"]')).not.toBeNull();
			expect(element.querySelector('app-reading-form')).toBeNull();
			expectNoRead();
		});

		it('should bring the definition, the account and the category of the layout and read once, with the account', async () => {
			create();
			await load(undefined, undefined, [nubank, itau]);
			await chooseFile();

			choose('Layout', 'Nubank');
			// The selects of the definition, which has just been drawn, show their value after a turn.
			await new Promise((resolve) => setTimeout(resolve));
			fixture.detectChanges();

			expect(fieldValue('Conta')).toBe('Conta corrente');
			expect(fieldValue('Categoria padrão')).toBe('Mercado');
			expect(fieldValue('Coluna do valor')).toBe('3');
			expect(field('Linhas a ignorar').querySelector('input')!.value).toBe('2');
			const read = expectRead();
			expect(sent(read).reading).toEqual(nubank.reading);
			expect(sent(read).accountId).toBe(CORRENTE_ID);
			flushLines(read, apiLines({ 2: { duplicateOf: PADARIA } }));
			await fixture.whenStable();

			expect(checkbox(2).checked).toBe(false);
			expect(text()).toContain('Possível duplicada de: Padaria Centro');
			expectNoRead();
		});

		it('should show the definition of a saved layout closed, and let it be opened', async () => {
			create();
			await load(undefined, undefined, [nubank]);
			await chooseFile();

			choose('Layout', 'Nubank');
			expect(definitionOpen()).toBe(false);
			expectRead().flush({ lines: [] });

			element.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
			fixture.detectChanges();
			expect(definitionOpen()).toBe(true);
			expectNoRead();
		});

		it('should open the definition of "Nova definição"', async () => {
			create();
			await load(undefined, undefined, [nubank]);
			await chooseFile();
			choose('Layout', 'Nubank');
			expectRead().flush({ lines: [] });

			choose('Layout', 'Nova definição');

			expect(definitionOpen()).toBe(true);
			expectRead().flush({ lines: [] });
		});

		it('should read when the file comes after the layout, once', async () => {
			create();
			await load(undefined, undefined, [nubank]);
			choose('Layout', 'Nubank');
			expectNoRead();
			await fieldsWritten();
			expect(fieldValue('Conta')).toBe('Conta corrente');

			await chooseFile();

			const read = expectRead();
			expect(sent(read).reading).toEqual(nubank.reading);
			expect(sent(read).accountId).toBe(CORRENTE_ID);
			flushLines(read);
			await fixture.whenStable();
		});

		it('should keep the account and the category already chosen when the layout has none, and say it has none when empty', async () => {
			create();
			await load(undefined, undefined, [itau]);
			await chooseFile();
			choose('Layout', 'Itaú');
			flushLines(expectRead());
			await fixture.whenStable();

			expect(fieldValue('Conta')).toBe('');
			expect(fieldValue('Categoria padrão')).toBe('');
			expect(text()).toContain('Este layout não tem conta padrão.');
			expect(text()).toContain('Este layout não tem categoria padrão.');

			choose('Categoria padrão', 'Salário');
			expect(text()).not.toContain('Este layout não tem categoria padrão.');
			expectNoRead();
		});

		it('should keep the account chosen before, with no hint, when the layout has no default account', async () => {
			create();
			await load(undefined, undefined, [itau]);
			choose('Conta', 'Poupança');
			await chooseFile();

			choose('Layout', 'Itaú');

			expect(fieldValue('Conta')).toBe('Poupança');
			expect(text()).not.toContain('Este layout não tem conta padrão.');
			const read = expectRead();
			expect(sent(read).accountId).toBe(POUPANCA_ID);
			flushLines(read);
			await fixture.whenStable();
		});

		it('should take a default account or category that is not in the lists as empty', async () => {
			const stale = buildImportLayout({
				id: 'velho',
				name: 'Velho',
				defaultAccountId: EXCLUIDA_ID,
				defaultCategoryId: EXCLUIDA_ID,
			});
			create();
			await load(undefined, undefined, [stale]);
			await chooseFile();

			choose('Layout', 'Velho');

			expect(fieldValue('Conta')).toBe('');
			expect(fieldValue('Categoria padrão')).toBe('');
			expect(text()).toContain('Este layout não tem conta padrão.');
			const read = expectRead();
			expect(sent(read).accountId).toBeNull();
			flushLines(read);
			await fixture.whenStable();
		});

		it('should read the file again with the account chosen afterwards, for a layout with no default account', async () => {
			create();
			await load(undefined, undefined, [itau]);
			await chooseFile();
			choose('Layout', 'Itaú');
			flushLines(expectRead());
			await fixture.whenStable();

			choose('Conta', 'Conta corrente');

			const read = expectRead();
			expect(sent(read).accountId).toBe(CORRENTE_ID);
			expect(sent(read).reading).toEqual(itau.reading);
			flushLines(read);
			await fixture.whenStable();
		});

		it('should go back to the initial definition on "Nova definição", without the account and the category of the layout, and read', async () => {
			await readWithNubank();

			choose('Layout', 'Nova definição');

			const read = expectRead();
			expect(sent(read).reading).toEqual(buildImportReading());
			expect(sent(read).accountId).toBeNull();
			flushLines(read);
			await fieldsWritten();
			expect(fieldValue('Conta')).toBe('');
			expect(fieldValue('Categoria padrão')).toBe('');
			expect(text()).not.toContain('Este layout não tem');
		});

		it('should keep the account and the category the person chose in "Nova definição" too', async () => {
			await readWithNubank();
			choose('Conta', 'Poupança');
			flushLines(expectRead());
			choose('Categoria padrão', 'Salário');

			choose('Layout', 'Nova definição');

			const read = expectRead();
			expect(sent(read).accountId).toBe(POUPANCA_ID);
			flushLines(read);
			await fieldsWritten();
			expect(fieldValue('Conta')).toBe('Poupança');
			expect(fieldValue('Categoria padrão')).toBe('Salário');
		});

		it('should take off the account and the category of the layout being left when the next one has none, and read once with no account', async () => {
			await readWithNubank();

			choose('Layout', 'Itaú');

			const read = expectRead();
			expect(sent(read).accountId).toBeNull();
			flushLines(read);
			await fieldsWritten();
			expect(fieldValue('Conta')).toBe('');
			expect(fieldValue('Categoria padrão')).toBe('');
			expect(field('Conta').textContent).toContain('Este layout não tem conta padrão.');
			expect(field('Categoria padrão').textContent).toContain('Este layout não tem categoria padrão.');
			expect(text()).not.toContain('Alterações não salvas');
			expectNoRead();
		});

		it('should keep the account chosen in place of the default of the layout being left, and take only its category off', async () => {
			await readWithNubank();
			choose('Conta', 'Poupança');
			flushLines(expectRead());

			choose('Layout', 'Itaú');

			const read = expectRead();
			expect(sent(read).accountId).toBe(POUPANCA_ID);
			flushLines(read);
			await fieldsWritten();
			expect(fieldValue('Conta')).toBe('Poupança');
			expect(fieldValue('Categoria padrão')).toBe('');
			expect(text()).toContain('Alterações não salvas: conta');
			expect(text()).not.toContain('Alterações não salvas: conta e categoria');
		});

		it('should keep the category chosen in place of the default of the layout being left, and take only its account off', async () => {
			await readWithNubank();
			choose('Categoria padrão', 'Salário');

			choose('Layout', 'Itaú');

			const read = expectRead();
			expect(sent(read).accountId).toBeNull();
			flushLines(read);
			await fieldsWritten();
			expect(fieldValue('Conta')).toBe('');
			expect(fieldValue('Categoria padrão')).toBe('Salário');
		});

		it('should take off an account chosen by hand that is also the default of the layout being left', async () => {
			create();
			await load(undefined, undefined, [nubank, itau]);
			choose('Conta', 'Conta corrente');
			await chooseFile();
			choose('Layout', 'Nubank');
			flushLines(expectRead());

			choose('Layout', 'Itaú');

			const read = expectRead();
			expect(sent(read).accountId).toBeNull();
			flushLines(read);
			await fieldsWritten();
			expect(fieldValue('Conta')).toBe('');
		});

		it('should not bring back an account that the default of a layout replaced', async () => {
			create();
			await load(undefined, undefined, [nubank, itau]);
			choose('Conta', 'Poupança');
			await chooseFile();
			choose('Layout', 'Nubank');
			flushLines(expectRead());

			choose('Layout', 'Itaú');

			const read = expectRead();
			expect(sent(read).accountId).toBeNull();
			flushLines(read);
			await fixture.whenStable();
		});

		it('should take the defaults of the next layout, the same as the ones being left or not', async () => {
			const conjunto = buildImportLayout({ id: 'conjunto', name: 'Conjunto', defaultAccountId: CORRENTE_ID });
			const reserva = buildImportLayout({ id: 'reserva', name: 'Reserva', defaultAccountId: POUPANCA_ID });
			create();
			await load(undefined, undefined, [nubank, conjunto, reserva]);
			await chooseFile();
			choose('Layout', 'Nubank');
			flushLines(expectRead());

			choose('Layout', 'Conjunto');
			let read = expectRead();
			expect(sent(read).accountId).toBe(CORRENTE_ID);
			flushLines(read);

			choose('Layout', 'Reserva');
			read = expectRead();
			expect(sent(read).accountId).toBe(POUPANCA_ID);
			flushLines(read);
			await fixture.whenStable();
		});

		it('should say why the account and the category left, with what to do, when "Arquivo" was already left once', async () => {
			await readWithNubank();
			advance();
			back();

			choose('Layout', 'Itaú');
			flushLines(expectRead());
			await fieldsWritten();

			expect(field('Conta').textContent).toContain('Este layout não tem conta padrão. Informe a conta.');
			expect(field('Categoria padrão').textContent).toContain(
				'Este layout não tem categoria padrão. Informe a categoria padrão.',
			);
		});

		it('should drop the preview and the adjustments of the rows, and read, when another layout is chosen', async () => {
			await readWithNubank();
			checkbox(3).click();
			fixture.detectChanges();
			expect(checkbox(3).checked).toBe(false);

			choose('Layout', 'Itaú');
			fixture.detectChanges();

			expect(element.querySelector('app-import-preview-table')).toBeNull();
			expect(text()).toContain('Lendo o arquivo…');
			const read = expectRead();
			expect(sent(read).reading).toEqual(itau.reading);
			flushLines(read);
			await fixture.whenStable();
			await fieldsWritten();
			expect(fieldValue('Conta')).toBe('');
			expect(checkbox(3).checked).toBe(true);
		});

		it('should read nothing when a layout is chosen with no file', async () => {
			create();
			await load(undefined, undefined, [nubank]);

			choose('Layout', 'Nubank');

			expectNoRead();
			expect(element.querySelector('app-reading-form')).toBeNull();
		});
	});

	describe('changing the definition', () => {
		beforeEach(async () => {
			await readNewDefinition();
			vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		});

		it('should read once, 500 ms after the last change, with the new definition and the file', async () => {
			toggleInvert();
			await vi.advanceTimersByTimeAsync(400);
			expectNoRead();

			typeNumber('Linhas a ignorar', '1');
			await vi.advanceTimersByTimeAsync(499);
			expectNoRead();

			await vi.advanceTimersByTimeAsync(1);
			const read = expectRead();
			expect(sent(read).reading).toEqual(buildImportReading({ invertSign: true, skippedLines: 1 }));
			expect(sent(read).file.name).toBe('extrato.txt');
			flushLines(read);
		});

		it('should keep the preview, with the check boxes, the categories and the import disabled, until the new read arrives', async () => {
			toggleInvert();

			expect(element.querySelector('app-import-preview-table')).not.toBeNull();
			expect(checkbox(2).disabled).toBe(true);
			expect(element.querySelector('mat-select[aria-label="Categoria da linha 2"]')!.getAttribute('aria-disabled')).toBe(
				'true',
			);

			await vi.advanceTimersByTimeAsync(500);
			const read = expectRead();
			fixture.detectChanges();
			expect(checkbox(2).disabled).toBe(true);
			expect(text()).toContain('Lendo o arquivo…');
			expect(text()).toContain('PADARIA SÃO JOÃO');

			flushLines(read, apiLines({ 2: { value: -43 } }));
			fixture.detectChanges();
			expect(checkbox(2).disabled).toBe(false);
			expect(text()).not.toContain('Lendo o arquivo…');
		});

		it('should replace the preview with the new lines and drop the adjustments of the rows', async () => {
			checkbox(2).click();
			fixture.detectChanges();
			expect(checkbox(2).checked).toBe(false);

			toggleInvert();
			await vi.advanceTimersByTimeAsync(500);
			flushLines(expectRead(), apiLines({ 2: { error: 'Valor inválido.', date: null, description: null, value: null } }));
			fixture.detectChanges();

			expect(text()).toContain('Valor inválido.');
			toggleInvert();
			await vi.advanceTimersByTimeAsync(500);
			flushLines(expectRead());
			fixture.detectChanges();
			expect(checkbox(2).checked).toBe(true);
		});

		it('should keep the filter and go back to the first page when the new read arrives', async () => {
			const lines = Array.from({ length: 120 }, (_, index) =>
				buildImportPreviewLine({ line: index + 1, description: `Item ${index + 1}`, value: -1 }),
			);
			toggleInvert();
			await vi.advanceTimersByTimeAsync(500);
			flushLines(expectRead(), lines);
			fixture.detectChanges();
			element.querySelector<HTMLElement>('mat-button-toggle[value="selected"] button')!.click();
			fixture.detectChanges();
			element.querySelector<HTMLElement>('.mat-mdc-paginator-navigation-next')!.click();
			fixture.detectChanges();
			expect(checkbox(51)).not.toBeNull();

			toggleInvert();
			await vi.advanceTimersByTimeAsync(500);
			flushLines(expectRead(), lines);
			fixture.detectChanges();

			expect(checkbox(1)).not.toBeNull();
			expect(checkbox(51)).toBeNull();
			expect(element.querySelector('mat-button-toggle[value="selected"]')!.classList).toContain(
				'mat-button-toggle-checked',
			);
		});

		it('should ask for the description when its column goes to the value, and read once it has another (scenario 35)', async () => {
			choose('Coluna do valor', '2');
			expect(fieldValue('Coluna da descrição')).toBe('');
			expect(field('Coluna da descrição').textContent).toContain('Informe a coluna da descrição.');
			expect(text()).toContain('Corrija a definição de leitura para continuar.');
			expect(element.querySelector('app-import-preview-table')).toBeNull();
			await vi.advanceTimersByTimeAsync(1000);
			expectNoRead();

			choose('Coluna da descrição', '3');
			await vi.advanceTimersByTimeAsync(500);

			const read = expectRead();
			expect(sent(read).reading.fields).toEqual([
				{ position: 1, destination: 'date', dateFormat: 'dayMonthYear' },
				{ position: 2, destination: 'value', valueFormat: 'commaDecimal' },
				{ position: 3, destination: 'description' },
			]);
			flushLines(read);
		});

		it('should read nothing, and let the preview and its adjustments count again, when the definition is back to the one in view', async () => {
			checkbox(2).click();
			fixture.detectChanges();
			toggleInvert();
			expect(checkbox(3).disabled).toBe(true);
			toggleInvert();

			await vi.advanceTimersByTimeAsync(500);

			expectNoRead();
			expect(checkbox(3).disabled).toBe(false);
			expect(checkbox(2).checked).toBe(false);
		});

		it('should take the preview off the screen and drop the pending read when the definition is invalid', async () => {
			toggleInvert();
			typeNumber('Linhas a ignorar', '101');

			expect(element.querySelector('app-import-preview-table')).toBeNull();
			expect(text()).toContain('Corrija a definição de leitura para continuar.');
			expect(text()).toContain('Informe de 0 a 100 linhas.');
			await vi.advanceTimersByTimeAsync(1000);
			expectNoRead();
		});

		it('should read again with the definition once it is valid again', async () => {
			typeNumber('Linhas a ignorar', '101');
			await vi.advanceTimersByTimeAsync(600);
			expectNoRead();

			typeNumber('Linhas a ignorar', '0');
			await vi.advanceTimersByTimeAsync(500);

			const read = expectRead();
			expect(sent(read).reading).toEqual(buildImportReading());
			flushLines(read);
			fixture.detectChanges();
			expect(text()).not.toContain('Corrija a definição de leitura para continuar.');
			expect(element.querySelector('app-import-preview-table')).not.toBeNull();
		});

		it('should drop a read in flight when the definition turns invalid, and ignore its answer', async () => {
			toggleInvert();
			await vi.advanceTimersByTimeAsync(500);
			const read = expectRead();

			typeNumber('Linhas a ignorar', '101');
			TestBed.tick();

			expect(read.cancelled).toBe(true);
			expect(element.querySelector('app-import-preview-table')).toBeNull();
		});

		it('should count only the answer of the last read: a new pause cancels the read in flight', async () => {
			toggleInvert();
			await vi.advanceTimersByTimeAsync(500);
			const first = expectRead();

			typeNumber('Linhas a ignorar', '1');
			await vi.advanceTimersByTimeAsync(500);
			TestBed.tick();
			expect(first.cancelled).toBe(true);
			const second = expectRead();
			expect(sent(second).reading.skippedLines).toBe(1);
			flushLines(second, apiLines({ 3: { value: 4000 } }));
			fixture.detectChanges();

			expect(text()).toContain('4.000,00');
		});

		it('should let a pause that ends with the definition of the read in flight cancel the read of the other definition', async () => {
			toggleInvert();
			await vi.advanceTimersByTimeAsync(500);
			const inFlight = expectRead();
			toggleInvert();
			await vi.advanceTimersByTimeAsync(500);

			TestBed.tick();
			expect(inFlight.cancelled).toBe(true);
			expectNoRead();
			expect(checkbox(2).disabled).toBe(false);
		});

		it('should read with the account chosen during the pause, in one read with the pending definition', async () => {
			toggleInvert();
			await vi.advanceTimersByTimeAsync(200);

			choose('Conta', 'Conta corrente');

			const read = expectRead();
			expect(sent(read).reading.invertSign).toBe(true);
			expect(sent(read).accountId).toBe(CORRENTE_ID);
			await vi.advanceTimersByTimeAsync(2000);
			expectNoRead();
			flushLines(read, apiLines({ 2: { duplicateOf: PADARIA } }));
			fixture.detectChanges();
			expect(checkbox(2).checked).toBe(false);
		});

		it('should read with the account when it is chosen during the pause of a definition equal to the preview', async () => {
			toggleInvert();
			toggleInvert();
			await vi.advanceTimersByTimeAsync(200);

			choose('Conta', 'Conta corrente');
			await vi.advanceTimersByTimeAsync(500);

			const read = expectRead();
			expect(sent(read).reading).toEqual(buildImportReading());
			expect(sent(read).accountId).toBe(CORRENTE_ID);
			flushLines(read);
			expectNoRead();
		});

		it('should not read when the default category is chosen, rows are marked, the filter changes or the definition opens', async () => {
			choose('Categoria padrão', 'Mercado');
			checkbox(3).click();
			fixture.detectChanges();
			element.querySelector<HTMLElement>('mat-button-toggle[value="selected"] button')!.click();
			element.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
			fixture.detectChanges();
			await vi.advanceTimersByTimeAsync(1000);

			expectNoRead();
		});
	});

	describe('the account', () => {
		it('should read the file again with the account and the same definition, and keep the filter, the marks and the categories', async () => {
			await readNewDefinition();
			choose('Categoria padrão', 'Mercado');
			checkbox(3).click();
			element.querySelector<HTMLElement>('mat-button-toggle[value="warning"] button')!.click();
			fixture.detectChanges();

			choose('Conta', 'Conta corrente');

			const read = expectRead();
			const readSent = sent(read);
			expect(readSent.accountId).toBe(CORRENTE_ID);
			expect(readSent.reading).toEqual(buildImportReading());
			expect(readSent.file.name).toBe('extrato.txt');
			flushLines(read, apiLines({ 2: { duplicateOf: PADARIA } }));
			await fixture.whenStable();

			// Line 2 is pointed and unselected; line 3, which the person unmarked, stays so; the balance line has a warning.
			expect(checkbox(2).checked).toBe(false);
			expect(text()).toContain('Possível duplicada de: Padaria Centro');
			expect(element.querySelector('mat-button-toggle[value="warning"]')!.classList).toContain(
				'mat-button-toggle-checked',
			);
			element.querySelector<HTMLElement>('mat-button-toggle[value="all"] button')!.click();
			fixture.detectChanges();
			expect(checkbox(3).checked).toBe(false);
			expect(fieldValue('Categoria padrão')).toBe('Mercado');
		});

		it('should say it is checking, lock the check boxes and keep the preview while the read with the account is pending', async () => {
			await readNewDefinition();
			choose('Conta', 'Conta corrente');
			const read = expectRead();
			fixture.detectChanges();

			expect(text()).toContain('Verificando possíveis duplicadas…');
			expect(text()).not.toContain('Lendo o arquivo…');
			expect(checkbox(3).disabled).toBe(true);
			expect(element.querySelector('app-import-preview-table')).not.toBeNull();

			flushLines(read);
			await fixture.whenStable();
			expect(text()).not.toContain('Verificando possíveis duplicadas…');
			expect(checkbox(3).disabled).toBe(false);
		});

		it('should apply the possible duplicates by the rules of FR-017 on each read with the account', async () => {
			await readNewDefinition();
			choose('Conta', 'Conta corrente');
			flushLines(expectRead(), apiLines({ 2: { duplicateOf: PADARIA } }));
			await fixture.whenStable();
			expect(checkbox(2).checked).toBe(false);

			// The person marks the pointed row; the next read points it again and unmarks it.
			checkbox(2).click();
			fixture.detectChanges();
			expect(checkbox(2).checked).toBe(true);
			choose('Conta', 'Poupança');
			flushLines(expectRead(), apiLines({ 2: { duplicateOf: PADARIA } }));
			await fixture.whenStable();
			expect(checkbox(2).checked).toBe(false);

			// A read that no longer points it marks it again.
			choose('Conta', 'Conta corrente');
			flushLines(expectRead());
			await fixture.whenStable();
			expect(checkbox(2).checked).toBe(true);
			expect(text()).not.toContain('Possível duplicada');
		});

		it('should read again with the account chosen during a read, and ignore the answer of the first', async () => {
			create();
			await load();
			await chooseFile();
			const first = expectRead();

			choose('Conta', 'Poupança');
			const second = expectRead();

			expect(first.cancelled).toBe(true);
			expect(sent(second).accountId).toBe(POUPANCA_ID);
			expect(sent(second).reading).toEqual(buildImportReading());
			flushLines(second, apiLines({ 3: { duplicateOf: PADARIA } }));
			await fixture.whenStable();
			expect(checkbox(3).checked).toBe(false);
		});

		it('should check again with the new account when it changes during the read with the previous one', async () => {
			await readNewDefinition();
			choose('Conta', 'Conta corrente');
			const first = expectRead();

			choose('Conta', 'Poupança');
			const second = expectRead();

			expect(first.cancelled).toBe(true);
			expect(sent(second).accountId).toBe(POUPANCA_ID);
			flushLines(second);
			await fixture.whenStable();
			expect(text()).not.toContain('Verificando possíveis duplicadas…');
		});

		it('should only keep the account, with no read, while there is no file', async () => {
			create();
			await load();

			choose('Conta', 'Conta corrente');

			expectNoRead();
			expect(fieldValue('Conta')).toBe('Conta corrente');
		});

		it('should only keep the account, with no read, while no layout or definition is chosen', async () => {
			create();
			await load(undefined, undefined, [nubank]);
			await chooseFile();

			choose('Conta', 'Conta corrente');

			expectNoRead();
		});

		it('should say there is no valid line and not read again when the account changes and no line is valid', async () => {
			create();
			await load();
			await chooseFile();
			flushLines(
				expectRead(),
				apiLines({
					1: { error: 'Data inválida.', date: null, description: null, value: null },
					2: { error: 'Data inválida.', date: null, description: null, value: null },
					3: { error: 'Data inválida.', date: null, description: null, value: null },
				}),
			);
			await fixture.whenStable();

			choose('Conta', 'Conta corrente');

			expect(text()).toContain('Nenhuma linha válida para importar.');
			expectNoRead();
		});

		it('should take the answer as a new read, and drop the adjustments, when the lines are not the same', async () => {
			await readNewDefinition();
			checkbox(3).click();
			fixture.detectChanges();
			expect(checkbox(3).checked).toBe(false);

			choose('Conta', 'Conta corrente');
			flushLines(expectRead(), apiLines().slice(0, 2));
			await fixture.whenStable();

			expect(element.querySelectorAll('tr[mat-row]')).toHaveLength(2);
			expect(checkbox(2).checked).toBe(true);
		});

		it('should keep the preview, show the message of the API and keep the import disabled when the read is refused', async () => {
			await readNewDefinition();
			choose('Categoria padrão', 'Mercado');
			choose('Conta', 'Conta corrente');

			expectRead().flush({ detail: 'O arquivo não tem transações.' }, { status: 400, statusText: 'Bad Request' });
			fixture.detectChanges();

			expect(text()).toContain('O arquivo não tem transações.');
			expect(element.querySelector('app-import-preview-table')).not.toBeNull();
			expect((button('Importar 2 transações') as HTMLButtonElement).disabled).toBe(true);
		});

		it('should say the check failed, keep the import disabled and check again on "Tentar de novo"', async () => {
			await readNewDefinition();
			choose('Categoria padrão', 'Mercado');
			choose('Conta', 'Conta corrente');
			expectRead().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			expect(text()).toContain('Não foi possível verificar as duplicadas.');
			expect(element.querySelector('app-import-preview-table')).not.toBeNull();
			expect((button('Importar 2 transações') as HTMLButtonElement).disabled).toBe(true);

			button('Tentar de novo')!.click();
			const read = expectRead();
			expect(sent(read).accountId).toBe(CORRENTE_ID);
			flushLines(read);
			await fixture.whenStable();

			expect(text()).not.toContain('Não foi possível verificar as duplicadas.');
			expect((button('Importar 2 transações') as HTMLButtonElement).disabled).toBe(false);
		});

		it('should read again when the account is chosen after a failed check', async () => {
			await readNewDefinition();
			choose('Conta', 'Conta corrente');
			expectRead().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			choose('Conta', 'Poupança');

			const read = expectRead();
			expect(sent(read).accountId).toBe(POUPANCA_ID);
			flushLines(read);
			await fixture.whenStable();
			expect(text()).not.toContain('Não foi possível verificar as duplicadas.');
		});
	});

	describe('failures of the read that brings a new preview', () => {
		it('should show the message of the API in place of the preview when it refuses the read, keeping the file and the definition', async () => {
			create();
			await load();
			await chooseFile();

			expectRead().flush({ detail: 'O arquivo não tem transações.' }, { status: 400, statusText: 'Bad Request' });
			fixture.detectChanges();

			expect(text()).toContain('O arquivo não tem transações.');
			expect(button('Tentar de novo')).toBeUndefined();
			expect(element.querySelector('app-import-preview-table')).toBeNull();
			expect(text()).toContain('extrato.txt');
			expect(element.querySelector('app-file-start')).not.toBeNull();
			expect(element.querySelector('app-reading-form')).not.toBeNull();
		});

		it('should say the file could not be read, with "Tentar de novo" that reads again with the same file and definition', async () => {
			create();
			await load();
			await chooseFile();
			expectRead().flush(null, { status: 500, statusText: 'Server Error' });
			fixture.detectChanges();

			expect(text()).toContain('Não foi possível ler o arquivo.');
			expect(element.querySelector('app-import-preview-table')).toBeNull();

			button('Tentar de novo')!.click();
			const read = expectRead();
			expect(sent(read).reading).toEqual(buildImportReading());
			flushLines(read);
			await fixture.whenStable();

			expect(text()).not.toContain('Não foi possível ler o arquivo.');
			expect(element.querySelector('app-import-preview-table')).not.toBeNull();
		});

		it('should drop the preview and show the message of the API when the read of a changed definition is refused', async () => {
			await readNewDefinition();
			vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
			toggleInvert();
			await vi.advanceTimersByTimeAsync(500);

			expectRead().flush({ detail: 'O arquivo não tem transações.' }, { status: 400, statusText: 'Bad Request' });
			fixture.detectChanges();

			expect(text()).toContain('O arquivo não tem transações.');
			expect(element.querySelector('app-import-preview-table')).toBeNull();
		});

		it('should drop the failure when a new read starts', async () => {
			create();
			await load();
			await chooseFile();
			expectRead().flush(null, { status: 500, statusText: 'Server Error' });
			fixture.detectChanges();

			await chooseFile();
			fixture.detectChanges();

			expect(text()).not.toContain('Não foi possível ler o arquivo.');
			flushLines(expectRead());
		});
	});

	describe('the layout in the import', () => {
		/** A layout whose default account and category were deleted: they count as empty. */
		const antigo = buildImportLayout({
			id: 'antigo',
			name: 'Antigo',
			defaultAccountId: EXCLUIDA_ID,
			defaultCategoryId: EXCLUIDA_ID,
		});
		const UNSAVED = 'Alterações não salvas';

		function useClock() {
			vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		}

		/** Changes the definition of the layout in use and answers the read that comes after the pause. */
		async function changeDefinition() {
			toggleInvert();
			await vi.advanceTimersByTimeAsync(500);
			flushLines(expectRead());
			fixture.detectChanges();
		}

		/** Clicks the button; the dialog (a fake) closes with nothing, and the test calls its `save` as the dialog does. */
		function openLayoutDialog(label: string): LayoutDialogData {
			dialog.open.mockReturnValue({ afterClosed: () => of(undefined) });
			button(label)!.click();
			fixture.detectChanges();
			const calls = dialog.open.mock.calls.filter(([component]) => component === LayoutDialog);
			return calls.at(-1)![1].data;
		}

		function inputOf(layout: ImportLayout, overrides: Partial<ImportLayoutInput> = {}): ImportLayoutInput {
			const { name, defaultAccountId, defaultCategoryId, reading } = layout;
			return { name, defaultAccountId, defaultCategoryId, reading, ...overrides };
		}

		/** What the dialog does with a `save`: subscribes, and leaves the error to the dialog, which stays open. */
		function saveWith(data: LayoutDialogData, input: ImportLayoutInput) {
			const outcome: { error?: unknown } = {};
			data.save(input).subscribe({ error: (error) => (outcome.error = error) });
			return outcome;
		}

		function expectLayoutsRequest(method: string, url: string): TestRequest {
			return httpTesting.expectOne((req) => req.method === method && req.url === url);
		}

		describe('unsaved changes', () => {
			it('should not say "Alterações não salvas" with "Nova definição" or with a layout as it is saved', async () => {
				await readNewDefinition([nubank]);
				expect(text()).not.toContain(UNSAVED);
				expect(button('Salvar alterações')).toBeUndefined();
				expect(button('Descartar alterações')).toBeUndefined();

				choose('Layout', 'Nubank');
				flushLines(expectRead());
				await fixture.whenStable();

				expect(text()).not.toContain(UNSAVED);
				expect(button('Salvar alterações')).toBeUndefined();
				expect(button('Descartar alterações')).toBeUndefined();
				expect(button('Salvar como layout')!.disabled).toBe(false);
			});

			it('should say it while the definition differs from the layout, and stop when it is changed back by hand', async () => {
				await readWithNubank();
				useClock();

				toggleInvert();
				expect(text()).toContain(UNSAVED);
				expect(button('Salvar alterações')!.disabled).toBe(false);
				expect(button('Descartar alterações')!.disabled).toBe(false);

				toggleInvert();
				expect(text()).not.toContain(UNSAVED);
				expect(button('Salvar alterações')).toBeUndefined();
				await vi.advanceTimersByTimeAsync(500);
				expectNoRead();
			});

			it('should say it for a different account or category, and not for one that is back to the layout', async () => {
				await readWithNubank();

				choose('Categoria padrão', 'Salário');
				expect(text()).toContain(UNSAVED);
				choose('Categoria padrão', 'Mercado');
				expect(text()).not.toContain(UNSAVED);

				choose('Conta', 'Poupança');
				expect(text()).toContain(UNSAVED);
				flushLines(expectRead());
				choose('Conta', 'Conta corrente');
				expect(text()).not.toContain(UNSAVED);
				flushLines(expectRead());
				await fixture.whenStable();
			});

			it('should say what differs, between the definition, the account and the category', async () => {
				await readWithNubank();
				useClock();
				const unsaved = () => element.querySelector('.unsaved')?.textContent?.trim();

				choose('Conta', 'Poupança');
				flushLines(expectRead());
				expect(unsaved()).toBe('Alterações não salvas: conta');

				choose('Categoria padrão', 'Salário');
				expect(unsaved()).toBe('Alterações não salvas: conta e categoria');

				await changeDefinition();
				expect(unsaved()).toBe('Alterações não salvas: definição, conta e categoria');

				choose('Categoria padrão', 'Mercado');
				choose('Conta', 'Conta corrente');
				flushLines(expectRead());
				fixture.detectChanges();
				expect(unsaved()).toBe('Alterações não salvas: definição');
			});

			it('should take a default account or category that is not in the lists as empty', async () => {
				create();
				await load(undefined, undefined, [antigo]);
				await chooseFile();
				choose('Layout', 'Antigo');
				flushLines(expectRead());
				await fixture.whenStable();

				expect(text()).not.toContain(UNSAVED);

				choose('Conta', 'Conta corrente');
				expect(text()).toContain(UNSAVED);
				flushLines(expectRead());
				await fixture.whenStable();
			});

			it('should say it, and allow only discarding, while the definition is invalid', async () => {
				await readWithNubank();
				useClock();

				typeNumber('Linhas a ignorar', '101');

				expect(text()).toContain(UNSAVED);
				expect(button('Descartar alterações')!.disabled).toBe(false);
				expect(button('Salvar alterações')!.disabled).toBe(true);
				expect(button('Salvar como layout')!.disabled).toBe(true);
			});

			it('should not offer "Salvar como layout" before a file and a definition, and offer it with "Nova definição"', async () => {
				create();
				await load(undefined, undefined, [nubank]);
				expect(button('Salvar como layout')!.disabled).toBe(true);

				await chooseFile();
				expect(button('Salvar como layout')!.disabled).toBe(true);

				choose('Layout', 'Nova definição');
				flushLines(expectRead());
				await fixture.whenStable();
				expect(button('Salvar como layout')!.disabled).toBe(false);
			});
		});

		describe('saving as a layout', () => {
			it('should open "Novo layout" with the account and the category of the screen and the definition in use', async () => {
				await readNewDefinition();
				choose('Conta', 'Conta corrente');
				flushLines(expectRead());
				choose('Categoria padrão', 'Salário');
				await fixture.whenStable();

				const data = openLayoutDialog('Salvar como layout');

				expect(data).toMatchObject({
					mode: 'new',
					name: '',
					accountId: CORRENTE_ID,
					categoryId: SALARIO_ID,
					reading: buildImportReading(),
					accounts: [corrente, poupanca],
					categories: [mercado, salario],
				});
			});

			it('should create the layout, say so, ask for the layouts again and choose it, without reading or touching the screen', async () => {
				await readNewDefinition([nubank]);
				choose('Conta', 'Poupança');
				flushLines(expectRead());
				choose('Categoria padrão', 'Salário');
				checkbox(3).click();
				fixture.detectChanges();
				const data = openLayoutDialog('Salvar como layout');
				// The dialog may save other defaults than the ones of the screen.
				const input = inputOf(buildImportLayout({ name: 'Meu banco' }), {
					defaultAccountId: CORRENTE_ID,
					defaultCategoryId: SALARIO_ID,
				});

				saveWith(data, input);
				const post = expectLayoutsRequest('POST', 'imports/layouts');
				expect(post.request.body).toEqual(input);
				post.flush(buildImportLayout({ ...input, id: 'novo' }));
				expect(snackBar.open).toHaveBeenCalledWith('Layout criado.', undefined, { duration: 3000 });
				expectList('layouts').flush(page([nubank, buildImportLayout({ ...input, id: 'novo' })]));
				await fixture.whenStable();

				expect(fieldValue('Layout')).toBe('Meu banco');
				expectNoRead();
				expect(fieldValue('Conta')).toBe('Poupança');
				expect(fieldValue('Categoria padrão')).toBe('Salário');
				expect(checkbox(3).checked).toBe(false);
				// What was saved is compared with the screen: the account of the screen is not the one saved.
				expect(text()).toContain(UNSAVED);
			});

			it('should not say "Alterações não salvas" when the screen is the layout that was saved', async () => {
				await readNewDefinition();
				choose('Conta', 'Conta corrente');
				flushLines(expectRead());
				choose('Categoria padrão', 'Mercado');
				await fixture.whenStable();
				const data = openLayoutDialog('Salvar como layout');
				const saved = buildImportLayout({
					id: 'novo',
					name: 'Meu banco',
					defaultAccountId: CORRENTE_ID,
					defaultCategoryId: MERCADO_ID,
				});

				saveWith(data, inputOf(saved));
				expectLayoutsRequest('POST', 'imports/layouts').flush(saved);
				expectList('layouts').flush(page([saved]));
				await fixture.whenStable();

				expect(fieldValue('Layout')).toBe('Meu banco');
				expect(text()).not.toContain(UNSAVED);
				expect(button('Salvar alterações')).toBeUndefined();
			});

			it('should take the account saved in the layout off when another layout, with none, is chosen', async () => {
				await readNewDefinition([itau]);
				choose('Conta', 'Conta corrente');
				flushLines(expectRead());
				choose('Categoria padrão', 'Mercado');
				await fixture.whenStable();
				const saved = buildImportLayout({ id: 'novo', name: 'Meu banco', defaultAccountId: CORRENTE_ID });
				saveWith(openLayoutDialog('Salvar como layout'), inputOf(saved));
				expectLayoutsRequest('POST', 'imports/layouts').flush(saved);
				expectList('layouts').flush(page([itau, saved]));
				await fixture.whenStable();

				choose('Layout', 'Itaú');

				const read = expectRead();
				expect(sent(read).accountId).toBeNull();
				flushLines(read);
				await fieldsWritten();
				expect(fieldValue('Conta')).toBe('');
				// The layout was saved with no category: the one on the screen is the person's.
				expect(fieldValue('Categoria padrão')).toBe('Mercado');
			});

			it('should ask for every page of the layouts again after saving: one request up to 100 layouts, one more for each 100', async () => {
				await readNewDefinition();
				const data = openLayoutDialog('Salvar como layout');
				const saved = buildImportLayout({ id: 'novo', name: 'Meu banco' });

				saveWith(data, inputOf(saved));
				expectLayoutsRequest('POST', 'imports/layouts').flush(saved);
				TestBed.tick();
				const first = httpTesting.expectOne((req) => req.method === 'GET' && req.url === 'imports/layouts');
				expect(first.request.params.toString()).toBe('page=1&pageSize=100');
				const others = Array.from({ length: 99 }, (_, index) => buildImportLayout({ id: `l${index}`, name: `L${index}` }));
				first.flush({ items: [saved, ...others], total: 101 });
				const second = httpTesting.expectOne((req) => req.method === 'GET' && req.url === 'imports/layouts');
				expect(second.request.params.toString()).toBe('page=2&pageSize=100');
				second.flush({ items: [buildImportLayout({ id: 'l100', name: 'L100' })], total: 101 });
				await fixture.whenStable();

				expect(fieldValue('Layout')).toBe('Meu banco');
			});

			it.each([
				['the message of the API', { detail: 'Conta não encontrada.' }, 'Conta não encontrada.'],
				['a generic message', null, 'Não foi possível salvar o layout.'],
			])('should show %s on a refusal, keep the dialog open and ask for nothing else', async (_, body, message) => {
				await readNewDefinition([nubank]);
				const data = openLayoutDialog('Salvar como layout');

				const outcome = saveWith(data, inputOf(buildImportLayout({ name: 'Meu banco' })));
				expectLayoutsRequest('POST', 'imports/layouts').flush(body, { status: 400, statusText: 'Bad Request' });

				expect(snackBar.open).toHaveBeenCalledWith(message, 'Fechar', { duration: 5000 });
				expect(outcome.error).toBeDefined();
				expect(snackBar.open).not.toHaveBeenCalledWith('Layout criado.', undefined, expect.anything());
				expect(fieldValue('Layout')).toBe('Nova definição');
				expectNoRead();
			});
		});

		describe('saving the changes', () => {
			it('should open "Salvar layout" with the name of the layout and the account, the category and the definition of the screen', async () => {
				await readWithNubank();
				useClock();
				await changeDefinition();
				choose('Categoria padrão', 'Salário');

				const data = openLayoutDialog('Salvar alterações');

				expect(data).toMatchObject({
					mode: 'save',
					name: 'Nubank',
					accountId: CORRENTE_ID,
					categoryId: SALARIO_ID,
					reading: { ...nubank.reading, invertSign: false },
				});
			});

			it('should edit the layout, say so and ask for the layouts again, with no read and the preview as it was', async () => {
				await readWithNubank();
				useClock();
				await changeDefinition();
				checkbox(3).click();
				fixture.detectChanges();
				const data = openLayoutDialog('Salvar alterações');
				const saved = buildImportLayout({ ...nubank, reading: { ...nubank.reading, invertSign: false } });

				saveWith(data, inputOf(saved));
				const put = expectLayoutsRequest('PUT', 'imports/layouts/nubank');
				expect(put.request.body).toEqual(inputOf(saved));
				put.flush(saved);
				expect(snackBar.open).toHaveBeenCalledWith('Layout salvo.', undefined, { duration: 3000 });
				expectList('layouts').flush(page([saved, itau]));
				await fixture.whenStable();

				expect(fieldValue('Layout')).toBe('Nubank');
				expect(text()).not.toContain(UNSAVED);
				expect(checkbox(3).checked).toBe(false);
				expectNoRead();
			});

			it('should say "Alterações não salvas" when the dialog saved another account or category than the ones of the screen', async () => {
				await readWithNubank();
				useClock();
				await changeDefinition();
				const data = openLayoutDialog('Salvar alterações');
				const saved = buildImportLayout({
					...nubank,
					defaultAccountId: POUPANCA_ID,
					reading: { ...nubank.reading, invertSign: false },
				});

				saveWith(data, inputOf(saved));
				expectLayoutsRequest('PUT', 'imports/layouts/nubank').flush(saved);
				expectList('layouts').flush(page([saved, itau]));
				fixture.detectChanges();

				expect(text()).toContain(UNSAVED);
				expect(fieldValue('Conta')).toBe('Conta corrente');
			});

			it('should show the message of the API when the layout was deleted elsewhere, and keep the layout chosen', async () => {
				await readWithNubank();
				useClock();
				await changeDefinition();
				const data = openLayoutDialog('Salvar alterações');

				const outcome = saveWith(data, inputOf(nubank));
				expectLayoutsRequest('PUT', 'imports/layouts/nubank').flush(
					{ detail: 'Layout de importação não encontrado.' },
					{ status: 404, statusText: 'Not Found' },
				);
				fixture.detectChanges();

				expect(snackBar.open).toHaveBeenCalledWith('Layout de importação não encontrado.', 'Fechar', { duration: 5000 });
				expect(outcome.error).toBeDefined();
				expect(fieldValue('Layout')).toBe('Nubank');
				expect(text()).toContain(UNSAVED);
			});

			it('should offer "Salvar como layout" to create another one from the layout with changes', async () => {
				await readWithNubank();
				useClock();
				await changeDefinition();

				const data = openLayoutDialog('Salvar como layout');

				expect(data).toMatchObject({ mode: 'new', name: '', reading: { ...nubank.reading, invertSign: false } });
			});
		});

		describe('discarding the changes', () => {
			it('should bring the definition, the account and the category back to the layout and read once, with the layout', async () => {
				await readWithNubank();
				useClock();
				await changeDefinition();
				choose('Conta', 'Poupança');
				flushLines(expectRead());
				choose('Categoria padrão', 'Salário');

				button('Descartar alterações')!.click();
				fixture.detectChanges();

				const read = expectRead();
				expect(sent(read).reading).toEqual(nubank.reading);
				expect(sent(read).accountId).toBe(CORRENTE_ID);
				flushLines(read);
				await fieldsWritten();
				expect(fieldValue('Conta')).toBe('Conta corrente');
				expect(fieldValue('Categoria padrão')).toBe('Mercado');
				expect(text()).not.toContain(UNSAVED);
				expect(button('Descartar alterações')).toBeUndefined();
				await vi.advanceTimersByTimeAsync(1000);
				expectNoRead();
			});

			it('should read again with the account of the layout, keeping the preview, when only the account differed', async () => {
				await readWithNubank();
				checkbox(3).click();
				choose('Conta', 'Poupança');
				flushLines(expectRead());
				await fixture.whenStable();

				button('Descartar alterações')!.click();
				fixture.detectChanges();

				const read = expectRead();
				expect(sent(read).accountId).toBe(CORRENTE_ID);
				flushLines(read);
				await fixture.whenStable();
				expect(fieldValue('Conta')).toBe('Conta corrente');
				expect(checkbox(3).checked).toBe(false);
			});

			it('should read nothing when only the category differed', async () => {
				await readWithNubank();
				choose('Categoria padrão', 'Salário');

				button('Descartar alterações')!.click();
				fixture.detectChanges();

				expectNoRead();
				await fieldsWritten();
				expect(fieldValue('Categoria padrão')).toBe('Mercado');
				expect(text()).not.toContain(UNSAVED);
			});

			it('should leave the account and the category empty when the layout has none, with no read for the empty account', async () => {
				create();
				await load(undefined, undefined, [itau]);
				await chooseFile();
				choose('Conta', 'Poupança');
				choose('Categoria padrão', 'Salário');
				choose('Layout', 'Itaú');
				flushLines(expectRead());
				await fixture.whenStable();
				expect(text()).toContain(UNSAVED);

				button('Descartar alterações')!.click();
				fixture.detectChanges();
				await fieldsWritten();

				expect(fieldValue('Conta')).toBe('');
				expect(fieldValue('Categoria padrão')).toBe('');
				expect(text()).not.toContain(UNSAVED);
				expectNoRead();
			});

			it('should read with the layout, in place of the empty preview, when the definition was invalid', async () => {
				await readWithNubank();
				useClock();
				typeNumber('Linhas a ignorar', '101');
				expect(element.querySelector('app-import-preview-table')).toBeNull();

				button('Descartar alterações')!.click();
				fixture.detectChanges();

				const read = expectRead();
				expect(sent(read).reading).toEqual(nubank.reading);
				flushLines(read);
				fixture.detectChanges();
				expect(text()).toContain('PADARIA SÃO JOÃO');
				expect(text()).not.toContain(UNSAVED);
			});
		});

		describe('a layout without the column of the description', () => {
			const DESCRIPTION = 'Coluna da descrição';
			const ASK = 'Informe a coluna da descrição.';
			const CORRECT = 'Corrija a definição de leitura para continuar.';
			/** Saved before the column was required, with both defaults: completing it gives the initial reading. */
			const extrato = buildImportLayout({
				id: 'extrato',
				name: 'Extrato antigo',
				defaultAccountId: CORRENTE_ID,
				defaultCategoryId: MERCADO_ID,
				reading: buildReadingWithoutDescription(),
			});
			const semPadroes = buildImportLayout({ ...extrato, id: 'sem', defaultAccountId: null, defaultCategoryId: null });

			async function chooseOld(layout = extrato) {
				create();
				await load(undefined, undefined, [layout, nubank]);
				await chooseFile();
				choose('Layout', layout.name);
				await fieldsWritten();
				useClock();
			}

			/** Gives the description its column and answers the read that comes after the pause. */
			async function complete() {
				choose(DESCRIPTION, '2');
				await vi.advanceTimersByTimeAsync(500);
				const read = expectRead();
				flushLines(read);
				fixture.detectChanges();
				return sent(read);
			}

			function unsaved() {
				return element.querySelector('.unsaved')?.textContent?.trim();
			}

			function expectToAskForTheColumn() {
				expect(definitionOpen()).toBe(true);
				expect(fieldValue(DESCRIPTION)).toBe('');
				expect(field(DESCRIPTION).textContent).toContain(ASK);
				expect(text()).toContain(CORRECT);
				expect(element.querySelector('app-import-preview-table')).toBeNull();
			}

			it('should come with its definition open, asking for the column, with nothing read or unsaved (scenario 36)', async () => {
				await chooseOld();

				expect(fieldValue('Conta')).toBe('Conta corrente');
				expect(fieldValue('Categoria padrão')).toBe('Mercado');
				advance();
				expect(openStepName()).toBe('Leitura');
				expectToAskForTheColumn();
				expect(stepButton('Avançar').disabled).toBe(true);
				expect(button('Salvar como layout')!.disabled).toBe(true);
				expect(text()).not.toContain(UNSAVED);
				await vi.advanceTimersByTimeAsync(1000);
				expectNoRead();
			});

			it('should read nothing when the file comes after the layout either', async () => {
				create();
				await load(undefined, undefined, [extrato]);
				choose('Layout', 'Extrato antigo');

				await chooseFile();

				expectToAskForTheColumn();
				expectNoRead();
			});

			it('should read once the column is chosen, and say the definition is not saved', async () => {
				await chooseOld();

				const read = await complete();

				expect(read.reading).toEqual(buildImportReading());
				expect(read.accountId).toBe(CORRENTE_ID);
				expect(text()).toContain('3 linhas lidas.');
				expect(unsaved()).toBe('Alterações não salvas: definição');
			});

			it('should be completed by "Salvar alterações", with the definition still open and no other read (SC-014)', async () => {
				await chooseOld();
				await complete();
				const data = openLayoutDialog('Salvar alterações');
				expect(data).toMatchObject({ mode: 'save', name: 'Extrato antigo', reading: buildImportReading() });
				const saved = buildImportLayout({ ...extrato, reading: buildImportReading() });

				saveWith(data, inputOf(saved));
				const put = expectLayoutsRequest('PUT', 'imports/layouts/extrato');
				expect(put.request.body).toEqual(inputOf(saved));
				put.flush(saved);
				expectList('layouts').flush(page([saved, nubank]));
				await fixture.whenStable();

				expect(text()).not.toContain(UNSAVED);
				expect(definitionOpen()).toBe(true);
				expect(fieldValue(DESCRIPTION)).toBe('2');
				expectNoRead();
			});

			it('should warn, when importing with it completed and not saved, that the definition is not saved', async () => {
				await chooseOld();
				await complete();
				dialog.open.mockReturnValue({ afterClosed: () => of(false) });

				button('Importar 2 transações')!.click();

				const [, { data }] = dialog.open.mock.calls.at(-1)!;
				expect(data.warning).toBe('A definição de leitura não está salva como layout.');
			});

			it('should say the definition is not saved only while another field differs, even with the column empty (FR-062)', async () => {
				await chooseOld();

				toggleInvert();
				expect(unsaved()).toBe('Alterações não salvas: definição');
				expect(button('Descartar alterações')!.disabled).toBe(false);
				expect(button('Salvar alterações')!.disabled).toBe(true);

				toggleInvert();
				expect(unsaved()).toBeUndefined();
				await vi.advanceTimersByTimeAsync(1000);
				expectNoRead();
			});

			it('should go back to the empty column, open, with no preview, when the changes are discarded (FR-063)', async () => {
				await chooseOld();
				await complete();
				element.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
				fixture.detectChanges();
				expect(definitionOpen()).toBe(false);

				button('Descartar alterações')!.click();
				fixture.detectChanges();

				expectToAskForTheColumn();
				expect(text()).not.toContain(UNSAVED);
				await vi.advanceTimersByTimeAsync(1000);
				expectNoRead();
			});

			it('should drop the read in progress, and the one of the pause, when the changes are discarded', async () => {
				await chooseOld();
				choose(DESCRIPTION, '2');
				button('Descartar alterações')!.click();
				fixture.detectChanges();
				await vi.advanceTimersByTimeAsync(1000);
				expectNoRead();

				choose(DESCRIPTION, '2');
				await vi.advanceTimersByTimeAsync(500);
				const read = expectRead();
				button('Descartar alterações')!.click();
				fixture.detectChanges();
				TestBed.tick();

				expect(read.cancelled).toBe(true);
				expectToAskForTheColumn();
			});

			it('should follow the account and the category as any layout when it has none', async () => {
				await chooseOld(semPadroes);
				expect(text()).toContain('Este layout não tem conta padrão.');

				choose('Conta', 'Poupança');
				choose('Categoria padrão', 'Salário');
				expect(unsaved()).toBe('Alterações não salvas: conta e categoria');
				advance();
				button('Descartar alterações')!.click();
				fixture.detectChanges();
				await fieldsWritten();

				expect(openStepName()).toBe('Arquivo');
				expect(fieldValue('Conta')).toBe('');
				expectToAskForTheColumn();
				expectNoRead();
			});

			it('should ask for the third column of a layout of two, and read with the three (FR-067)', async () => {
				const duasColunas = buildImportLayout({
					...extrato,
					reading: buildReadingWithoutDescription({
						delimitedText: { separator: ';', columnCount: 2 },
						fields: [
							{ position: 1, destination: 'date', dateFormat: 'dayMonthYear' },
							{ position: 2, destination: 'value', valueFormat: 'commaDecimal' },
						],
					}),
				});
				await chooseOld(duasColunas);
				expectToAskForTheColumn();
				expect(field('Número de colunas').textContent).toContain('Informe de 3 a 100 colunas: data, valor e descrição.');
				expect(text()).not.toContain(UNSAVED);

				typeNumber('Número de colunas', '3');
				choose(DESCRIPTION, '3');
				await vi.advanceTimersByTimeAsync(500);

				const read = expectRead();
				expect(sent(read).reading).toMatchObject({
					delimitedText: { columnCount: 3 },
					fields: [
						{ position: 1, destination: 'date' },
						{ position: 2, destination: 'value' },
						{ position: 3, destination: 'description' },
					],
				});
				flushLines(read);
			});

			it('should take the preview of another layout off, and close the definition again when that one comes back', async () => {
				create();
				await load(undefined, undefined, [nubank, extrato]);
				await chooseFile();
				choose('Layout', 'Nubank');
				flushLines(expectRead());
				await fixture.whenStable();

				choose('Layout', 'Extrato antigo');
				expectToAskForTheColumn();
				expectNoRead();

				choose('Layout', 'Nubank');
				expect(definitionOpen()).toBe(false);
				flushLines(expectRead());
				await fixture.whenStable();
			});
		});

		describe('the confirmation', () => {
			const WARNING = 'A definição de leitura não está salva como layout.';

			/** Asks to import and answers "no", so nothing is sent; returns what the confirmation showed. */
			function confirmationData() {
				dialog.open.mockReturnValue({ afterClosed: () => of(false) });
				(button('Importar 2 transações') as HTMLButtonElement).click();
				const calls = dialog.open.mock.calls.filter(([component]) => component === ConfirmDialog);
				return calls.at(-1)![1].data;
			}

			it('should warn that the definition is not saved with "Nova definição"', async () => {
				await readNewDefinition();
				choose('Conta', 'Conta corrente');
				flushLines(expectRead());
				choose('Categoria padrão', 'Mercado');
				await fixture.whenStable();

				expect(confirmationData().warning).toBe(WARNING);
			});

			it('should warn when the definition of the layout was changed and is not saved', async () => {
				await readWithNubank();
				useClock();
				await changeDefinition();

				expect(confirmationData().warning).toBe(WARNING);
			});

			it('should keep the warning apart from the invalid rows, which are in the message', async () => {
				await readNewDefinition();
				choose('Conta', 'Conta corrente');
				flushLines(expectRead(), [
					...apiLines(),
					buildImportPreviewLine({ line: 4, error: 'Linha incompleta.', date: null, description: null, value: null }),
				]);
				choose('Categoria padrão', 'Mercado');
				await fixture.whenStable();

				const { message, warning } = confirmationData();
				expect(message).toMatch(/1 linha inválida fica de fora\.$/);
				expect(warning).toBe(WARNING);
			});

			it('should not warn with a layout as it is saved, or with a difference only in the account or the category', async () => {
				await readWithNubank();
				expect(confirmationData().warning).toBeUndefined();

				choose('Categoria padrão', 'Salário');
				expect(confirmationData().warning).toBeUndefined();

				choose('Conta', 'Poupança');
				flushLines(expectRead());
				await fixture.whenStable();
				expect(confirmationData().warning).toBeUndefined();
			});

			it('should not warn once the definition was saved as a layout', async () => {
				await readNewDefinition();
				choose('Conta', 'Conta corrente');
				flushLines(expectRead());
				choose('Categoria padrão', 'Mercado');
				await fixture.whenStable();
				const saved = buildImportLayout({ id: 'novo', name: 'Meu banco' });
				saveWith(openLayoutDialog('Salvar como layout'), inputOf(saved));
				expectLayoutsRequest('POST', 'imports/layouts').flush(saved);
				expectList('layouts').flush(page([saved]));
				await fixture.whenStable();

				expect(confirmationData().warning).toBeUndefined();
			});
		});

		describe('while the import is sent', () => {
			it('should lock the actions of the layout, and unlock them when the import is refused', async () => {
				await readWithNubank();
				useClock();
				await changeDefinition();
				choose('Categoria padrão', 'Mercado');
				(button('Importar 2 transações') as HTMLButtonElement).click();
				fixture.detectChanges();
				const request = httpTesting.expectOne((req) => req.method === 'POST' && req.url === 'transactions/batch');

				expect(button('Salvar como layout')!.disabled).toBe(true);
				expect(button('Salvar alterações')!.disabled).toBe(true);
				expect(button('Descartar alterações')!.disabled).toBe(true);

				request.flush({ detail: 'Muito grande.' }, { status: 413, statusText: 'Payload Too Large' });
				fixture.detectChanges();
				expect(button('Salvar como layout')!.disabled).toBe(false);
				expect(button('Salvar alterações')!.disabled).toBe(false);
				expect(button('Descartar alterações')!.disabled).toBe(false);
				flushLines(expectRead());
			});
		});

		describe('announcements and privacy', () => {
			function announced() {
				return announcer.announce.mock.calls.map(([message]) => message);
			}

			it('should announce the state of the read in "Leitura": on opening it, at its end and at its failure', async () => {
				create();
				await load(undefined, undefined, [nubank]);
				await chooseFile();
				choose('Layout', 'Nubank');
				const read = expectRead();
				expect(announced()).toEqual([]);

				advance();
				TestBed.tick();
				expect(announced()).toEqual(['Lendo o arquivo…']);

				flushLines(read);
				TestBed.tick();
				expect(announced()).toEqual(['Lendo o arquivo…', '3 linhas lidas.']);

				useClock();
				toggleInvert();
				await vi.advanceTimersByTimeAsync(500);
				const again = expectRead();
				again.flush(null, { status: 500, statusText: 'Server Error' });
				TestBed.tick();
				expect(announced()).toEqual([
					'Lendo o arquivo…',
					'3 linhas lidas.',
					'Lendo o arquivo…',
					'Não foi possível ler o arquivo.',
				]);
			});

			it('should announce that the definition is invalid, and the message of the API when it refuses the read', async () => {
				await readWithNubank();
				advance();
				useClock();
				TestBed.tick();
				announcer.announce.mockClear();

				typeNumber('Linhas a ignorar', '101');
				TestBed.tick();
				expect(announced()).toEqual(['Corrija a definição de leitura para continuar.']);

				typeNumber('Linhas a ignorar', '3');
				await vi.advanceTimersByTimeAsync(500);
				expectRead().flush({ detail: 'O arquivo não tem transações.' }, { status: 400, statusText: 'Bad Request' });
				TestBed.tick();
				expect(announced().at(-1)).toBe('O arquivo não tem transações.');
			});

			it('should announce the state again on opening "Leitura", and nothing of the read in the other steps', async () => {
				await readWithNubank();
				expect(announced()).toEqual([]);
				advance();
				TestBed.tick();
				expect(announced()).toEqual(['3 linhas lidas.']);

				advance();
				TestBed.tick();
				expect(announced()).toEqual(['3 linhas lidas.']);

				back();
				TestBed.tick();
				expect(announced()).toEqual(['3 linhas lidas.', '3 linhas lidas.']);
			});

			it('should not announce the read as the reading of a file when it only checks the account', async () => {
				await readNewDefinition();
				announcer.announce.mockClear();

				choose('Conta', 'Conta corrente');
				const read = expectRead();
				flushLines(read);
				await fixture.whenStable();

				expect(announcer.announce).not.toHaveBeenCalledWith('Lendo o arquivo…');
				expect(announcer.announce).toHaveBeenCalledWith('Verificando possíveis duplicadas…');
			});

			it('should keep the file, its start and its lines out of the storage, the address and the logs', async () => {
				const setItem = vi.spyOn(Storage.prototype, 'setItem');
				const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
					vi.spyOn(console, method).mockImplementation(() => undefined),
				);
				const address = window.location.href;
				await readWithNubank();
				useClock();
				await changeDefinition();
				saveWith(openLayoutDialog('Salvar alterações'), inputOf(nubank));
				expectLayoutsRequest('PUT', 'imports/layouts/nubank').flush(nubank);
				expectList('layouts').flush(page([nubank, itau]));
				dialog.open.mockReturnValue({ afterClosed: () => of(true) });
				(button('Importar 2 transações') as HTMLButtonElement).click();
				httpTesting.expectOne((req) => req.url === 'transactions/batch').flush({ created: 2 });

				expect(setItem).not.toHaveBeenCalled();
				expect(localStorage.length).toBe(0);
				expect(sessionStorage.length).toBe(0);
				expect(window.location.href).toBe(address);
				expect(navigate).toHaveBeenCalledWith(['/transactions'], { queryParams: { accountId: CORRENTE_ID } });
				// Angular itself warns in development when the preview is replaced (NG0956); no log has the file or its lines.
				const logged = JSON.stringify(logs.map((log) => log.mock.calls));
				for (const content of ['PADARIA', 'SALÁRIO', 'SALDO ANTERIOR', 'extrato.txt', '5.000,00']) {
					expect(logged).not.toContain(content);
				}
				setItem.mockRestore();
				for (const log of logs) log.mockRestore();
			});
		});
	});

	describe('importing', () => {
		const NBSP = new RegExp(String.fromCharCode(160), 'g');

		function importButton(label: string) {
			return button(label) as HTMLButtonElement;
		}

		/** Starts the import, which the dialog (a fake) confirms at once. */
		function startImport(label = 'Importar 2 transações') {
			importButton(label).click();
			fixture.detectChanges();
			return httpTesting.expectOne((req) => req.method === 'POST' && req.url === 'transactions/batch');
		}

		it('should import a statement with six actions: the file, the layout, "Avançar" twice, the import and the confirmation', async () => {
			await readWithNubank();
			advance();
			advance();
			expect(openStepName()).toBe('Conferência');

			expect(importButton('Importar 2 transações').disabled).toBe(false);
			startImport().flush({ created: 2 });

			expect(dialog.open).toHaveBeenCalledTimes(1);
			expect(navigate).toHaveBeenCalled();
		});

		it('should import without saving the definition as a layout', async () => {
			await readNewDefinition();
			choose('Conta', 'Conta corrente');
			flushLines(expectRead());
			choose('Categoria padrão', 'Mercado');
			await fixture.whenStable();

			startImport().flush({ created: 2 });

			expect(navigate).toHaveBeenCalledWith(['/transactions'], { queryParams: { accountId: CORRENTE_ID } });
		});

		it('should only enable the import with an account, a default category, a finished read and a selected row', async () => {
			await readNewDefinition();
			expect(importButton('Importar 2 transações').disabled).toBe(true);

			choose('Categoria padrão', 'Mercado');
			expect(importButton('Importar 2 transações').disabled).toBe(true);

			choose('Conta', 'Conta corrente');
			const read = expectRead();
			fixture.detectChanges();
			expect(importButton('Importar 2 transações').disabled).toBe(true);

			flushLines(read);
			await fixture.whenStable();
			expect(importButton('Importar 2 transações').disabled).toBe(false);

			checkbox(2).click();
			checkbox(3).click();
			fixture.detectChanges();
			expect(importButton('Importar 0 transações').disabled).toBe(true);
		});

		it('should keep the import disabled without a default category', async () => {
			await readNewDefinition();
			choose('Conta', 'Conta corrente');
			flushLines(expectRead());
			await fixture.whenStable();

			expect(importButton('Importar 2 transações').disabled).toBe(true);
		});

		it('should say "Importar 1 transação" for a single row', async () => {
			await readWithNubank();
			checkbox(2).click();
			fixture.detectChanges();

			expect(importButton('Importar 1 transação').disabled).toBe(false);
		});

		it('should ask for confirmation with the account and the totals, and send nothing if it is cancelled', async () => {
			await readWithNubank();
			dialog.open.mockReturnValue({ afterClosed: () => of(false) });

			importButton('Importar 2 transações').click();

			const { data } = dialog.open.mock.calls[0][1];
			expect(data.title).toBe('Importar 2 transações na conta Conta corrente?');
			expect(data.message.replace(NBSP, ' ')).toBe('Entradas: R$ 5.000,00. Saídas: R$ 42,90.');
			expect(data.confirmLabel).toBe('Importar');
			httpTesting.expectNone('transactions/batch');
		});

		describe('the invalid rows in the confirmation (FR-070)', () => {
			const INVALID = { error: 'Linha incompleta.', date: null, description: null, value: null };

			/** Reads the lines with "Nubank", asks to import and answers "no"; returns the text of the confirmation. */
			async function messageFor(lines: ImportPreviewLine[], label: string) {
				create();
				await load(undefined, undefined, [nubank]);
				await chooseFile();
				choose('Layout', 'Nubank');
				flushLines(expectRead(), lines);
				await fixture.whenStable();
				dialog.open.mockReturnValue({ afterClosed: () => of(false) });
				importButton(label).click();
				return (dialog.open.mock.calls[0][1].data.message as string).replace(NBSP, ' ');
			}

			it('should say after the totals that one invalid row stays out', async () => {
				expect(await messageFor(apiLines({ 2: INVALID }), 'Importar 1 transação')).toBe(
					'Entradas: R$ 5.000,00. Saídas: R$ 0,00. 1 linha inválida fica de fora.',
				);
			});

			it('should count the invalid rows in the plural, as the app writes numbers', async () => {
				const lines = [
					buildImportPreviewLine({ line: 1, value: -1 }),
					...Array.from({ length: 1200 }, (_, index) => buildImportPreviewLine({ line: index + 2, ...INVALID })),
				];

				expect(await messageFor(lines, 'Importar 1 transação')).toBe(
					'Entradas: R$ 0,00. Saídas: R$ 1,00. 1.200 linhas inválidas ficam de fora.',
				);
			});

			it('should say nothing of the valid rows that are not selected: a balance and a possible duplicate', async () => {
				expect(await messageFor(apiLines({ 2: { duplicateOf: PADARIA } }), 'Importar 1 transação')).toBe(
					'Entradas: R$ 5.000,00. Saídas: R$ 0,00.',
				);
			});
		});

		it('should word the confirmation for a single row in the singular', async () => {
			await readWithNubank();
			checkbox(2).click();
			fixture.detectChanges();
			dialog.open.mockReturnValue({ afterClosed: () => of(false) });

			importButton('Importar 1 transação').click();

			expect(dialog.open.mock.calls[0][1].data.title).toBe('Importar 1 transação na conta Conta corrente?');
		});

		it('should send the selected rows, in the file order, with their date, description, value, category and account', async () => {
			await readWithNubank();

			const request = startImport();

			const items: TransactionBatchItem[] = [
				{
					description: 'PADARIA SÃO JOÃO',
					date: '2026-11-05',
					value: -42.9,
					categoryId: MERCADO_ID,
					accountId: CORRENTE_ID,
				},
				{
					description: 'SALÁRIO',
					date: '2026-11-06',
					value: 5000,
					categoryId: MERCADO_ID,
					accountId: CORRENTE_ID,
				},
			];
			expect(request.request.body).toEqual({ items });
			request.flush({ created: 2 });
		});

		it('should send the category chosen for a row and leave the unmarked ones out', async () => {
			await readWithNubank();
			checkbox(3).click();
			fixture.detectChanges();

			const request = startImport('Importar 1 transação');

			expect(request.request.body.items).toHaveLength(1);
			expect(request.request.body.items[0].description).toBe('PADARIA SÃO JOÃO');
			request.flush({ created: 1 });
		});

		it('should lock the page, and show a spinner on the button, while the import is sent', async () => {
			await readWithNubank();

			const request = startImport();

			expect(importButton('Importar 2 transações').disabled).toBe(true);
			expect(importButton('Importar 2 transações').querySelector('mat-progress-spinner')).not.toBeNull();
			expect(button('Escolher arquivo')!.disabled).toBe(true);
			expect(checkbox(3).disabled).toBe(true);
			for (const label of ['Layout', 'Separador', 'Coluna da data', 'Conta', 'Categoria padrão']) {
				expect(field(label).querySelector('mat-select')!.getAttribute('aria-disabled')).toBe('true');
			}
			expect(field('Linhas a ignorar').querySelector('input')!.disabled).toBe(true);
			request.flush({ created: 2 });
		});

		it('should stay in "Conferência" while the import is sent, and let the person go back once it is refused', async () => {
			await readWithNubank();
			advance();
			advance();

			const request = startImport();
			expect(stepButton('Voltar').disabled).toBe(true);
			for (const name of ['Arquivo', 'Leitura']) {
				goByName(name);
				expect(openStepName()).toBe('Conferência');
			}

			request.flush({ detail: 'Muito grande.' }, { status: 413, statusText: 'Payload Too Large' });
			fixture.detectChanges();
			flushLines(expectRead());
			await fixture.whenStable();
			back();
			expect(openStepName()).toBe('Leitura');
		});

		it('should say what was imported and go to the transactions of the account', async () => {
			await readWithNubank();

			startImport().flush({ created: 2 });

			expect(snackBar.open).toHaveBeenCalledWith('2 transações importadas.', undefined, { duration: 3000 });
			expect(navigate).toHaveBeenCalledWith(['/transactions'], { queryParams: { accountId: CORRENTE_ID } });
		});

		it('should write quantities above 999 in the pt-BR way: on the button, in the confirmation and in the snackbar', async () => {
			create();
			await load(undefined, undefined, [nubank]);
			await chooseFile();
			choose('Layout', 'Nubank');
			const lines = Array.from({ length: 2000 }, (_, index) =>
				buildImportPreviewLine({ line: index + 1, description: `Item ${index + 1}`, value: -1 }),
			);
			flushLines(expectRead(), lines);
			await fixture.whenStable();

			expect(importButton('Importar 2.000 transações').disabled).toBe(false);
			const request = startImport('Importar 2.000 transações');

			expect(dialog.open.mock.calls[0][1].data.title).toBe('Importar 2.000 transações na conta Conta corrente?');
			request.flush({ created: 2000 });
			expect(snackBar.open).toHaveBeenCalledWith('2.000 transações importadas.', undefined, { duration: 3000 });
		});

		it('should say "1 transação importada." for a single row', async () => {
			await readWithNubank();
			checkbox(2).click();
			fixture.detectChanges();

			startImport('Importar 1 transação').flush({ created: 1 });

			expect(snackBar.open).toHaveBeenCalledWith('1 transação importada.', undefined, { duration: 3000 });
		});

		it('should show the reasons of the API on the rows, keep the preview and explain in a snackbar', async () => {
			await readWithNubank();

			startImport().flush(
				{ detail: 'Algumas transações são inválidas.', errors: { 'items[0]': ['Categoria inexistente'] } },
				{ status: 400, statusText: 'Bad Request' },
			);
			fixture.detectChanges();

			expect(text()).toContain('Categoria inexistente');
			expect(snackBar.open).toHaveBeenCalledWith('Algumas transações são inválidas.', 'Fechar', { duration: 5000 });
			expect(navigate).not.toHaveBeenCalled();
			expectNoRead();
			expect(importButton('Importar 2 transações').disabled).toBe(false);
			expect(checkbox(3).disabled).toBe(false);
		});

		it('should drop the reasons of the API when the import is tried again', async () => {
			await readWithNubank();
			startImport().flush(
				{ detail: 'Inválido.', errors: { 'items[0]': ['Categoria inexistente'] } },
				{ status: 400, statusText: 'Bad Request' },
			);
			fixture.detectChanges();

			const request = startImport();

			expect(text()).not.toContain('Categoria inexistente');
			request.flush({ created: 2 });
		});

		it('should drop the reasons of the API of every row when the account changes, and read with the new one', async () => {
			await readWithNubank();
			startImport().flush(
				{ detail: 'Inválido.', errors: { 'items[0]': ['Categoria inexistente'] } },
				{ status: 400, statusText: 'Bad Request' },
			);
			fixture.detectChanges();

			choose('Conta', 'Poupança');

			expect(text()).not.toContain('Categoria inexistente');
			flushLines(expectRead());
			await fixture.whenStable();
		});

		it('should show the message of the API on any other failure, read again with the account and only then allow another import', async () => {
			await readWithNubank();

			startImport().flush({ detail: 'Muito grande.' }, { status: 413, statusText: 'Payload Too Large' });
			fixture.detectChanges();

			expect(snackBar.open).toHaveBeenCalledWith('Muito grande.', 'Fechar', { duration: 5000 });
			const read = expectRead();
			expect(sent(read).accountId).toBe(CORRENTE_ID);
			expect(sent(read).reading).toEqual(nubank.reading);
			fixture.detectChanges();
			expect(importButton('Importar 2 transações').disabled).toBe(true);
			flushLines(read, apiLines({ 2: { duplicateOf: PADARIA } }));
			await fixture.whenStable();

			// The batch was registered in spite of the failure: the row is a possible duplicate, unselected.
			expect(checkbox(2).checked).toBe(false);
			expect(importButton('Importar 1 transação').disabled).toBe(false);
		});

		it('should keep the import disabled when the read after a failure fails too', async () => {
			await readWithNubank();
			startImport().flush(null, { status: 500, statusText: 'Server Error' });
			fixture.detectChanges();

			expectRead().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();

			expect(text()).toContain('Não foi possível verificar as duplicadas.');
			expect(importButton('Importar 2 transações').disabled).toBe(true);
		});

		it('should use a generic message when the API gives none', async () => {
			await readWithNubank();

			startImport().flush(null, { status: 500, statusText: 'Server Error' });
			fixture.detectChanges();

			expect(snackBar.open).toHaveBeenCalledWith('Não foi possível importar as transações.', 'Fechar', {
				duration: 5000,
			});
			flushLines(expectRead());
		});

		it('should make exactly one request to register and none to read, whatever the person marks or chooses', async () => {
			await readWithNubank();
			choose('Categoria padrão', 'Salário');
			checkbox(3).click();
			checkbox(3).click();
			fixture.detectChanges();
			expectNoRead();

			startImport().flush({ created: 2 });

			expectNoRead();
		});

		it('should announce the check and the import to screen readers', async () => {
			await readNewDefinition();
			choose('Categoria padrão', 'Mercado');
			choose('Conta', 'Conta corrente');
			fixture.detectChanges();
			expect(announcer.announce).toHaveBeenCalledWith('Verificando possíveis duplicadas…');
			flushLines(expectRead());
			await fixture.whenStable();

			startImport().flush({ created: 2 });

			expect(announcer.announce).toHaveBeenCalledWith('Importando as transações…');
		});

		it('should keep the content of the file out of the browser storage', async () => {
			const setItem = vi.spyOn(Storage.prototype, 'setItem');
			await readWithNubank();
			startImport().flush({ created: 2 });

			expect(setItem).not.toHaveBeenCalled();
			expect(localStorage.length).toBe(0);
			expect(sessionStorage.length).toBe(0);
			setItem.mockRestore();
		});
	});

	describe('steps', () => {
		const MISSING = ['Escolha um arquivo.', 'Informe o layout.', 'Informe a conta.', 'Informe a categoria padrão.'];

		function actions(name: string) {
			return Array.from(stepContent(name).querySelectorAll('.step-actions button')).map((action) =>
				action.textContent?.trim(),
			);
		}

		it('should show the progress of the lists in place of the steps', async () => {
			create();
			TestBed.tick();
			expect(element.querySelector('mat-stepper')).toBeNull();

			await load();
			expect(element.querySelector('mat-stepper')).not.toBeNull();
		});

		it('should go through "Arquivo", "Leitura" and "Conferência", starting in "Arquivo", with the others closed', async () => {
			create();
			await load();

			const names = Array.from(element.querySelectorAll('mat-step-header .mat-step-label'));
			expect(names.map((name) => name.textContent?.trim())).toEqual(['Arquivo', 'Leitura', 'Conferência']);
			expect(openStepName()).toBe('Arquivo');
			expect(stepContent('Arquivo').hasAttribute('inert')).toBe(false);
			expect(stepContent('Leitura').hasAttribute('inert')).toBe(true);
			expect(stepContent('Conferência').hasAttribute('inert')).toBe(true);
		});

		it('should have in each step only what belongs to it, with its actions', async () => {
			await readWithNubank();

			const file = stepContent('Arquivo');
			expect(file.contains(fileInput())).toBe(true);
			for (const label of ['Layout', 'Conta', 'Categoria padrão']) expect(file.contains(field(label))).toBe(true);
			expect(actions('Arquivo')).toEqual(['Avançar']);

			const reading = stepContent('Leitura');
			for (const selector of ['app-file-start', 'app-reading-form']) {
				expect(reading.contains(element.querySelector(selector))).toBe(true);
			}
			expect(reading.contains(button('Salvar como layout')!)).toBe(true);
			expect(actions('Leitura')).toEqual(['Voltar', 'Avançar']);

			const review = stepContent('Conferência');
			expect(review.contains(element.querySelector('app-import-preview-table'))).toBe(true);
			expect(review.textContent).toContain('extrato.txt · Conta Conta corrente');
			expect(actions('Conferência')).toEqual(['Voltar', 'Importar 2 transações']);
		});

		it('should name the account in use next to the preview', async () => {
			await readWithNubank();
			choose('Conta', 'Poupança');
			flushLines(expectRead());
			await fixture.whenStable();

			expect(stepContent('Conferência').textContent).toContain('extrato.txt · Conta Poupança');
		});

		describe('leaving "Arquivo"', () => {
			it.each<[string, () => void]>([
				['"Avançar"', () => advance()],
				['the name of the next step', () => goByName('Leitura')],
				['the name of the last step', () => goByName('Conferência')],
			])('should stay and say what is missing on each field, by %s', async (_, leave) => {
				create();
				await load(undefined, undefined, [nubank, itau]);
				for (const message of MISSING) expect(text()).not.toContain(message);

				leave();

				expect(openStepName()).toBe('Arquivo');
				expect(stepContent('Arquivo').textContent).toContain('Escolha um arquivo.');
				expect(field('Layout').textContent).toContain('Informe o layout.');
				expect(field('Conta').textContent).toContain('Informe a conta.');
				expect(field('Categoria padrão').textContent).toContain('Informe a categoria padrão.');
			});

			it('should say only what is still missing, and go on once nothing is', async () => {
				create();
				await load(undefined, undefined, [itau]);
				await chooseFile();
				choose('Layout', 'Itaú');
				flushLines(expectRead());
				await fixture.whenStable();
				advance();

				expect(openStepName()).toBe('Arquivo');
				expect(MISSING.filter((message) => text().includes(message))).toEqual([
					'Informe a conta.',
					'Informe a categoria padrão.',
				]);

				choose('Conta', 'Conta corrente');
				flushLines(expectRead());
				choose('Categoria padrão', 'Mercado');
				await fixture.whenStable();
				expect(MISSING.filter((message) => text().includes(message))).toEqual([]);

				advance();
				expect(openStepName()).toBe('Leitura');
			});

			it('should show the refusal of the file, and not that it is missing, when it was refused', async () => {
				create();
				await load(undefined, undefined, [nubank]);
				const big = fileOf('x', 'enorme.txt');
				Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 + 1 });
				Object.defineProperty(fileInput(), 'files', { configurable: true, value: [big] });
				fileInput().dispatchEvent(new Event('change'));
				choose('Layout', 'Nubank');
				advance();

				expect(openStepName()).toBe('Arquivo');
				expect(text()).toContain('O arquivo passa de 5 MB.');
				expect(text()).not.toContain('Escolha um arquivo.');
			});

			it('should open "Leitura" while the file is still being read', async () => {
				create();
				await load(undefined, undefined, [nubank]);
				await chooseFile();
				choose('Layout', 'Nubank');
				const read = expectRead();
				advance();

				expect(openStepName()).toBe('Leitura');
				expect(stepButton('Avançar').disabled).toBe(true);

				flushLines(read);
				await fixture.whenStable();
				expect(stepButton('Avançar').disabled).toBe(false);
			});
		});

		describe('leaving "Leitura"', () => {
			beforeEach(async () => {
				await readWithNubank();
				advance();
				vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
			});

			it('should wait for the read of the definition: during the pause and the request, and until it works', async () => {
				expect(stepButton('Avançar').disabled).toBe(false);

				toggleInvert();
				expect(stepButton('Avançar').disabled).toBe(true);
				goByName('Conferência');
				expect(openStepName()).toBe('Leitura');

				await vi.advanceTimersByTimeAsync(500);
				const read = expectRead();
				fixture.detectChanges();
				expect(stepButton('Avançar').disabled).toBe(true);

				flushLines(read);
				fixture.detectChanges();
				expect(stepButton('Avançar').disabled).toBe(false);
				advance();
				expect(openStepName()).toBe('Conferência');
			});

			it('should not go on with an invalid definition', async () => {
				typeNumber('Linhas a ignorar', '101');

				expect(stepButton('Avançar').disabled).toBe(true);
				goByName('Conferência');
				expect(openStepName()).toBe('Leitura');
			});

			it.each([
				[400, { detail: 'O arquivo não tem transações.' }],
				[500, null],
			])('should not go on when the read answers %i, but go back to choose another file', async (status, body) => {
				toggleInvert();
				await vi.advanceTimersByTimeAsync(500);
				expectRead().flush(body, { status, statusText: 'Error' });
				fixture.detectChanges();

				expect(stepButton('Avançar').disabled).toBe(true);
				goByName('Conferência');
				expect(openStepName()).toBe('Leitura');

				back();
				expect(openStepName()).toBe('Arquivo');
			});

			it('should go on with no valid line, so the reasons can be seen', async () => {
				toggleInvert();
				await vi.advanceTimersByTimeAsync(500);
				flushLines(expectRead(), [buildImportPreviewLine({ line: 1, error: 'Valor inválido.' })]);
				fixture.detectChanges();
				advance();

				expect(openStepName()).toBe('Conferência');
				expect(stepContent('Conferência').textContent).toContain('Nenhuma linha válida para importar.');
			});
		});

		describe('by their names', () => {
			it('should not open "Conferência" before "Leitura" was opened with the file and the layout', async () => {
				await readWithNubank();

				goByName('Conferência');
				expect(openStepName()).toBe('Arquivo');

				goByName('Leitura');
				expect(openStepName()).toBe('Leitura');
				goByName('Arquivo');
				goByName('Conferência');
				expect(openStepName()).toBe('Conferência');
			});

			it.each<[string, () => Promise<void>]>([
				['the same file', () => chooseFile()],
				['another layout', async () => choose('Layout', 'Itaú')],
				['"Nova definição"', async () => choose('Layout', 'Nova definição')],
			])('should ask to go through "Leitura" again after choosing %s', async (_, chooseAgain) => {
				await readWithNubank();
				// Chosen in place of the defaults of the layout, they stay when it changes (FR-069).
				choose('Conta', 'Poupança');
				flushLines(expectRead());
				choose('Categoria padrão', 'Salário');
				await fixture.whenStable();
				advance();
				back();

				await chooseAgain();
				flushLines(expectRead());
				await fixture.whenStable();
				goByName('Conferência');
				expect(openStepName()).toBe('Arquivo');

				advance();
				advance();
				expect(openStepName()).toBe('Conferência');
			});

			it('should still open "Conferência" after the account changes or the layout is saved', async () => {
				await readWithNubank();
				advance();
				back();
				choose('Conta', 'Poupança');
				flushLines(expectRead());
				const saved = { ...nubank, defaultAccountId: POUPANCA_ID };
				dialog.open.mockReturnValue({ afterClosed: () => of(undefined) });
				button('Salvar alterações')!.click();
				(dialog.open.mock.calls.at(-1)![1].data as LayoutDialogData).save(saved).subscribe();
				httpTesting.expectOne((req) => req.method === 'PUT').flush(saved);
				expectList('layouts').flush(page([saved, itau]));
				await fixture.whenStable();

				goByName('Conferência');
				expect(openStepName()).toBe('Conferência');
			});
		});

		it('should go back and forth with no request and nothing lost', async () => {
			await readWithNubank();
			advance();
			element.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
			advance();
			checkbox(2).click();
			fixture.detectChanges();
			const filter = Array.from(element.querySelectorAll('mat-button-toggle')).find((toggle) =>
				toggle.textContent?.includes('Com aviso'),
			)!;
			filter.querySelector('button')!.click();
			fixture.detectChanges();

			back();
			expect(openStepName()).toBe('Leitura');
			expect(definitionOpen()).toBe(true);
			back();
			expect(openStepName()).toBe('Arquivo');
			expect(text()).toContain('extrato.txt');
			expect([fieldValue('Layout'), fieldValue('Conta'), fieldValue('Categoria padrão')]).toEqual([
				'Nubank',
				'Conta corrente',
				'Mercado',
			]);
			advance();
			advance();

			expectNoRead();
			expect(definitionOpen()).toBe(true);
			expect(filter.classList).toContain('mat-button-toggle-checked');
			expect(button('Importar 1 transação')).toBeDefined();
		});

		it('should keep "Leitura" concluded, and the marks, when the account changes', async () => {
			await readWithNubank();
			advance();
			advance();
			checkbox(2).click();
			fixture.detectChanges();
			goByName('Arquivo');

			choose('Conta', 'Poupança');
			const read = expectRead();
			goByName('Conferência');
			expect(openStepName()).toBe('Conferência');
			expect(stepContent('Conferência').textContent).toContain('Verificando possíveis duplicadas…');

			flushLines(read);
			await fixture.whenStable();
			expect(checkbox(2).checked).toBe(false);
		});

		it('should go back to "Arquivo", with the message on the fields, when discarding empties the account and the category', async () => {
			create();
			await load(undefined, undefined, [itau]);
			await chooseFile();
			choose('Layout', 'Itaú');
			flushLines(expectRead());
			choose('Conta', 'Poupança');
			flushLines(expectRead());
			choose('Categoria padrão', 'Salário');
			await fixture.whenStable();
			advance();
			expect(openStepName()).toBe('Leitura');

			button('Descartar alterações')!.click();
			await fixture.whenStable();

			expect(openStepName()).toBe('Arquivo');
			expect(field('Conta').textContent).toContain('Informe a conta.');
			expect(field('Categoria padrão').textContent).toContain('Informe a categoria padrão.');
		});

		it('should stay in "Leitura" when discarding brings back the account of the layout', async () => {
			await readWithNubank();
			choose('Conta', 'Poupança');
			flushLines(expectRead());
			advance();

			button('Descartar alterações')!.click();
			fixture.detectChanges();
			flushLines(expectRead());
			await fixture.whenStable();

			expect(openStepName()).toBe('Leitura');
		});

		it('should come back to the same step, with everything chosen, after the lists fail and load again', async () => {
			await readWithNubank();
			advance();
			dialog.open.mockReturnValue({ afterClosed: () => of(undefined) });
			button('Salvar como layout')!.click();
			(dialog.open.mock.calls.at(-1)![1].data as LayoutDialogData).save(nubank).subscribe();
			httpTesting.expectOne((req) => req.method === 'POST' && req.url === 'imports/layouts').flush(nubank);
			expectList('layouts').flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();
			expect(element.querySelector('mat-stepper')).toBeNull();

			button('Tentar de novo')!.click();
			await load(undefined, undefined, [nubank]);

			expect(openStepName()).toBe('Leitura');
			expect(text()).toContain('extrato.txt');
			advance();
			expect(openStepName()).toBe('Conferência');
			expect(button('Importar 2 transações')!.disabled).toBe(false);
		});
	});

	describe('the state of the read', () => {
		function state() {
			return stepContent('Leitura').querySelector('.reading-state')?.textContent?.trim();
		}

		function lines(count: number, invalid: number) {
			return Array.from({ length: count }, (_, index) =>
				buildImportPreviewLine({ line: index + 1, ...(index < invalid ? { error: 'Valor inválido.' } : {}) }),
			);
		}

		function useClock() {
			vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		}

		it.each([
			[1, 0, '1 linha lida.'],
			[1, 1, '1 linha lida, 1 inválida.'],
			[3, 0, '3 linhas lidas.'],
			[3, 1, '3 linhas lidas, 1 inválida.'],
			[3, 2, '3 linhas lidas, 2 inválidas.'],
			[2000, 1200, '2.000 linhas lidas, 1.200 inválidas.'],
		])('should sum up a read of %i lines, %i of them invalid, as "%s"', async (count, invalid, summary) => {
			create();
			await load(undefined, undefined, [nubank]);
			await chooseFile();
			choose('Layout', 'Nubank');
			flushLines(expectRead(), lines(count, invalid));
			await fixture.whenStable();

			expect(state()).toBe(summary);
		});

		it('should keep the summary during the pause, and then say it is reading until the new one arrives', async () => {
			await readWithNubank();
			useClock();

			toggleInvert();
			expect(state()).toBe('3 linhas lidas.');

			await vi.advanceTimersByTimeAsync(500);
			const read = expectRead();
			fixture.detectChanges();
			expect(state()).toBe('Lendo o arquivo…');
			expect(stepContent('Leitura').querySelector('[aria-label="Lendo o arquivo"]')).not.toBeNull();

			flushLines(read, lines(3, 3));
			fixture.detectChanges();
			expect(state()).toBe('3 linhas lidas, 3 inválidas.');
			expect(stepContent('Leitura').querySelector('[aria-label="Lendo o arquivo"]')).toBeNull();
		});

		it('should ask to correct an invalid definition, and say it is reading once it is valid, even during the pause', async () => {
			await readWithNubank();
			useClock();

			typeNumber('Linhas a ignorar', '101');
			expect(state()).toBe('Corrija a definição de leitura para continuar.');

			typeNumber('Linhas a ignorar', '0');
			expect(state()).toBe('Lendo o arquivo…');
			await vi.advanceTimersByTimeAsync(500);
			flushLines(expectRead());
			fixture.detectChanges();
			expect(state()).toBe('3 linhas lidas.');
		});

		it('should show the message of the API when it refuses the read', async () => {
			create();
			await load(undefined, undefined, [nubank]);
			await chooseFile();
			choose('Layout', 'Nubank');
			expectRead().flush({ detail: 'O arquivo não tem transações.' }, { status: 400, statusText: 'Bad Request' });
			await fixture.whenStable();

			expect(state()).toBe('O arquivo não tem transações.');
		});

		it('should offer "Tentar de novo" when the read fails', async () => {
			create();
			await load(undefined, undefined, [nubank]);
			await chooseFile();
			choose('Layout', 'Nubank');
			expectRead().flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();
			expect(state()).toContain('Não foi possível ler o arquivo.');

			button('Tentar de novo')!.click();
			flushLines(expectRead());
			await fixture.whenStable();
			expect(state()).toBe('3 linhas lidas.');
		});

		it('should not change while the read is only for the account', async () => {
			await readWithNubank();
			choose('Conta', 'Poupança');
			const read = expectRead();

			expect(state()).toBe('3 linhas lidas.');
			read.flush(null, { status: 500, statusText: 'Server Error' });
			await fixture.whenStable();
			expect(state()).toBe('3 linhas lidas.');
		});

		it('should not be in "Arquivo", even when the read already started', async () => {
			create();
			await load(undefined, undefined, [nubank]);
			await chooseFile();
			choose('Layout', 'Nubank');
			const read = expectRead();

			expect(stepContent('Arquivo').textContent).not.toContain('Lendo o arquivo…');
			flushLines(read);
			await fixture.whenStable();
		});
	});

	describe('the adjustments of "Conferência"', () => {
		const WARNING = 'Mudar o arquivo, o layout ou a definição descarta os ajustes da Conferência.';

		function stepsWithWarning() {
			return ['Arquivo', 'Leitura', 'Conferência'].filter((name) => stepContent(name).textContent?.includes(WARNING));
		}

		it('should warn in "Arquivo" and "Leitura" that a new read drops them, once there is one', async () => {
			await readWithNubank();
			expect(stepsWithWarning()).toEqual([]);

			checkbox(2).click();
			fixture.detectChanges();
			expect(stepsWithWarning()).toEqual(['Arquivo', 'Leitura']);
		});

		it('should keep the warning when only the account changes, and drop it with the read that drops them', async () => {
			await readWithNubank();
			checkbox(2).click();
			choose('Conta', 'Poupança');
			flushLines(expectRead());
			await fixture.whenStable();
			expect(stepsWithWarning()).toEqual(['Arquivo', 'Leitura']);

			choose('Layout', 'Itaú');
			flushLines(expectRead());
			await fixture.whenStable();
			expect(stepsWithWarning()).toEqual([]);
		});
	});

	describe('the steps for the keyboard and screen readers', () => {
		it('should move the focus to the name of the step that opens', async () => {
			await readWithNubank();

			stepButton('Avançar').focus();
			advance();
			expect(document.activeElement).toBe(stepName('Leitura'));

			stepButton('Voltar').focus();
			back();
			expect(document.activeElement).toBe(stepName('Arquivo'));
		});

		it('should name the state of a concluded step in Portuguese', async () => {
			await readWithNubank();
			advance();

			expect(stepName('Arquivo').textContent).toContain('Editável');
		});

		it('should show "Conferência" as unavailable again when another file asks to go through "Leitura"', async () => {
			await readWithNubank();
			advance();
			advance();
			goByName('Arquivo');
			expect(stepName('Conferência').getAttribute('aria-disabled')).toBeNull();

			await chooseFile();
			flushLines(expectRead());
			await fixture.whenStable();

			expect(stepName('Conferência').getAttribute('aria-disabled')).toBe('true');
			expect(stepName('Conferência').textContent).not.toContain('Editável');
		});
	});

	describe('leaving', () => {
		function unload() {
			const event = new Event('beforeunload', { cancelable: true });
			window.dispatchEvent(event);
			return event.defaultPrevented;
		}

		it('should have no import to discard until a file is chosen', async () => {
			create();
			await load();

			expect(fixture.componentInstance.hasPendingImport()).toBe(false);
			expect(unload()).toBe(false);
		});

		it('should have an import to discard once a file is chosen, even with no preview', async () => {
			create();
			await load(undefined, undefined, [nubank]);
			await chooseFile();

			expect(element.querySelector('app-import-preview-table')).toBeNull();
			expect(fixture.componentInstance.hasPendingImport()).toBe(true);
			expect(unload()).toBe(true);
		});

		it('should have no import to discard when the file was refused', async () => {
			create();
			await load();
			const input = fileInput();
			const big = fileOf('x', 'enorme.txt');
			Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 + 1 });
			Object.defineProperty(input, 'files', { configurable: true, value: [big] });
			input.dispatchEvent(new Event('change'));
			await new Promise((resolve) => setTimeout(resolve));
			fixture.detectChanges();

			expect(fixture.componentInstance.hasPendingImport()).toBe(false);
			expect(unload()).toBe(false);
		});

		it('should warn before the tab closes or reloads while a preview is on screen', async () => {
			await readNewDefinition();

			expect(fixture.componentInstance.hasPendingImport()).toBe(true);
			expect(unload()).toBe(true);
		});

		it('should not warn once the import is registered', async () => {
			await readWithNubank();
			button('Importar 2 transações')!.click();
			httpTesting.expectOne('transactions/batch').flush({ created: 2 });

			expect(fixture.componentInstance.hasPendingImport()).toBe(false);
			expect(unload()).toBe(false);
		});

		describe('while the batch is being sent (FR-068)', () => {
			async function send() {
				await readWithNubank();
				button('Importar 2 transações')!.click();
				return httpTesting.expectOne('transactions/batch');
			}

			it('should tell how the sending ended: registered', async () => {
				const ended = vi.fn();
				const request = await send();
				fixture.componentInstance.importEnded.subscribe(ended);
				expect(fixture.componentInstance.importing()).toBe(true);

				request.flush({ created: 2 });

				expect(ended).toHaveBeenCalledExactlyOnceWith(true);
			});

			it('should tell how the sending ended: refused', async () => {
				const ended = vi.fn();
				const request = await send();
				fixture.componentInstance.importEnded.subscribe(ended);

				request.flush(
					{ detail: 'Inválido.', errors: { 'items[0]': ['Categoria inexistente'] } },
					{ status: 400, statusText: 'Bad Request' },
				);

				expect(ended).toHaveBeenCalledExactlyOnceWith(false);
				expect(fixture.componentInstance.importing()).toBe(false);
			});

			it('should only say it is registered, without changing the page, to who already left', async () => {
				const request = await send();
				fixture.destroy();

				request.flush({ created: 2 });

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('2 transações importadas.', undefined, { duration: 3000 });
				expect(navigate).not.toHaveBeenCalled();
			});

			it('should not take to the transactions who is leaving for another page', async () => {
				const request = await send();
				vi.spyOn(TestBed.inject(Router), 'currentNavigation').mockReturnValue({} as Navigation);

				request.flush({ created: 2 });

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('2 transações importadas.', undefined, { duration: 3000 });
				expect(navigate).not.toHaveBeenCalled();
			});

			it.each([
				['refuses', { detail: 'O lote tem itens inválidos.', errors: { 'items[0]': ['Inválido'] } }, 400],
				['fails', { detail: 'Muito grande.' }, 413],
			])('should only say it failed, with no read, to who already left when the API %s', async (_, body, status) => {
				const request = await send();
				fixture.destroy();

				request.flush(body, { status, statusText: 'Error' });

				expect(snackBar.open).toHaveBeenCalledExactlyOnceWith('Não foi possível importar as transações.', 'Fechar', {
					duration: 5000,
				});
				expectNoRead();
			});
		});

		it('should have no "Cancelar": only "Layouts" in the header, with or without a preview', async () => {
			const headerActions = () =>
				Array.from(element.querySelectorAll('app-page-header a, app-page-header button')).map((action) =>
					action.textContent?.trim(),
				);
			create();
			await load(undefined, undefined, [nubank, itau]);

			expect(headerActions()).toEqual(['Layouts']);

			await chooseFile();
			choose('Layout', 'Nubank');
			flushLines(expectRead());
			await fixture.whenStable();

			expect(element.querySelector('app-import-preview-table')).not.toBeNull();
			expect(headerActions()).toEqual(['Layouts']);
			expect(button('Cancelar')).toBeUndefined();
		});

		it('should have "Layouts" in the header, leading to the layouts page', async () => {
			create();
			await load();

			const link = element.querySelector<HTMLAnchorElement>('app-page-header a');

			expect(link?.textContent?.trim()).toBe('Layouts');
			expect(link?.getAttribute('href')).toBe('/import/layouts');
		});
	});
});
