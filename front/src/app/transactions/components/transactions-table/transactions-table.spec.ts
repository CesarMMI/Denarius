import { registerLocaleData } from '@angular/common';
import { provideLocale } from '../../../core/providers/locale.providers';
import localePt from '@angular/common/locales/pt';
import { resourceFromSnapshots, ResourceSnapshot, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Sort } from '@angular/material/sort';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { Account } from '../../../shared/accounts/account';
import { buildCategory } from '../../../shared/categories/category-fixture';
import { Category } from '../../../shared/categories/category';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { buildTransaction } from '../../testing/transaction-fixture';
import { listSelection, ListSelection } from '../../../shared/paging/list-selection';
import { Transaction } from '../../types/transaction';
import { TransactionsTable } from './transactions-table';

registerLocaleData(localePt);

const MERCADO_ID = '3f2a1c4e-0000-4000-8000-0000000000a1';
const SALARIO_ID = '3f2a1c4e-0000-4000-8000-0000000000a2';
const FEIRA_ID = '7b1d2e3f-0000-4000-8000-0000000000b1';
const PAGAMENTO_ID = '7b1d2e3f-0000-4000-8000-0000000000b2';
const PADARIA_ID = '7b1d2e3f-0000-4000-8000-0000000000b3';
const CORRENTE_ID = '7c1d2e3f-0000-4000-8000-0000000000c1';
const POUPANCA_ID = '7c1d2e3f-0000-4000-8000-0000000000c2';

describe('TransactionsTable', () => {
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
	const pagamento = buildTransaction({
		id: PAGAMENTO_ID,
		description: 'Salário',
		categoryId: SALARIO_ID,
		accountId: POUPANCA_ID,
		value: 8600,
		date: '2026-09-05',
	});

	const loading = { status: 'loading', value: undefined } as const;
	const failed = { status: 'error', error: new Error('Server Error') } as const;

	let fixture: ComponentFixture<TransactionsTable>;
	let element: HTMLElement;
	let selection: ListSelection;
	/** What the table reads of the list of the page; the list is a longer one, of which these are the loaded rows. */
	let list: {
		items: WritableSignal<Transaction[]>;
		total: WritableSignal<number>;
		firstLoading: WritableSignal<boolean>;
		error: WritableSignal<boolean>;
	};
	let categories: WritableSignal<ResourceSnapshot<Category[] | undefined>>;
	let accounts: WritableSignal<ResourceSnapshot<Account[] | undefined>>;

	beforeEach(async () => {
		TestBed.configureTestingModule({ providers: [provideLocale()] });
		selection = TestBed.runInInjectionContext(() => listSelection(() => 0));
		list = {
			items: signal([feira, pagamento]),
			total: signal(22),
			firstLoading: signal(false),
			error: signal(false),
		};
		categories = signal({ status: 'resolved', value: [mercado, salario] });
		accounts = signal({ status: 'resolved', value: [corrente, poupanca] });

		fixture = TestBed.createComponent(TransactionsTable);
		element = fixture.nativeElement;
		fixture.componentRef.setInput('list', list);
		fixture.componentRef.setInput('selection', selection);
		fixture.componentRef.setInput('sort', { active: 'date', direction: 'desc' });
		fixture.componentRef.setInput('categories', resourceFromSnapshots(categories));
		fixture.componentRef.setInput('accounts', resourceFromSnapshots(accounts));
		await fixture.whenStable();
	});

	function column(name: string) {
		return Array.from(element.querySelectorAll(`tr[mat-row] .mat-column-${name}`)).map((cell) =>
			cell.textContent?.trim(),
		);
	}

	function chipColors(name: string) {
		return fixture.debugElement
			.queryAll(By.css(`tr[mat-row] .mat-column-${name} mat-chip`))
			.map((chip) => chip.injector.get(MatChipColor).color());
	}

	function noDataRow() {
		return element.querySelector('td[colspan]')?.textContent?.trim();
	}

	function rowButton(row: number, label: 'Editar' | 'Excluir') {
		return element.querySelectorAll<HTMLButtonElement>(`tr[mat-row] button[aria-label="${label}"]`)[row];
	}

	it('should list the transactions with a chip in the color of their category', () => {
		expect(column('date')).toEqual(['24/09/2026', '05/09/2026']);
		expect(column('description')).toEqual(['Feira', 'Salário']);
		expect(column('category')).toEqual(['Mercado', 'Salário']);
		expect(chipColors('category')).toEqual(['#43A047', '#1E88E5']);
	});

	it('should show the account of each transaction as a chip in its color, between the category and the value', () => {
		expect(Array.from(element.querySelectorAll('th')).map((cell) => cell.textContent?.trim())).toEqual([
			'',
			'Data',
			'Descrição',
			'Categoria',
			'Conta',
			'Valor',
			'',
		]);
		expect(column('account')).toEqual(['Conta corrente', 'Poupança']);
		expect(chipColors('account')).toEqual(['#8E24AA', '#00897B']);
	});

	it('should leave the account empty when it is not among the accounts loaded', async () => {
		accounts.set({ status: 'resolved', value: [corrente] });
		await fixture.whenStable();

		expect(column('account')).toEqual(['Conta corrente', '']);
	});

	it('should show the account name as plain text', async () => {
		accounts.set({ status: 'resolved', value: [{ ...corrente, name: '<b>teste</b>' }] });
		await fixture.whenStable();

		const chip = element.querySelector('tr[mat-row] .mat-column-account mat-chip')!;
		expect(chip.textContent).toContain('<b>teste</b>');
		expect(chip.querySelector('b')).toBeNull();
	});

	it('should mark the income in green, and neither an expense nor zero (FR-005, FR-006)', async () => {
		list.items.set([feira, pagamento, buildTransaction({ id: PADARIA_ID, value: 0 })]);
		await fixture.whenStable();

		const [expense, income, zero] = Array.from(element.querySelectorAll('tr[mat-row] .mat-column-value'));
		expect(expense.textContent).toContain('-R$');
		expect(expense.textContent).toContain('186,42');
		expect(income.textContent).toContain('8.600,00');
		expect(income.classList).toContain('positive');
		for (const cell of [expense, zero]) {
			expect(cell.classList).not.toContain('positive');
		}
		for (const cell of [expense, income, zero]) {
			expect(cell.classList).not.toContain('negative');
		}
	});

	it('should show the date and the value in the fixed-width font (FR-010)', () => {
		for (const name of ['date', 'value']) {
			const cells = Array.from(element.querySelectorAll(`tr[mat-row] .mat-column-${name}`));
			expect(cells.map((cell) => cell.classList.contains('figure'))).toEqual([true, true]);
		}
	});

	it('should mark the transactions followed by another of the same date', async () => {
		const padaria = buildTransaction({
			id: PADARIA_ID,
			description: 'Padaria',
			value: -13.58,
			date: '2026-09-24',
		});
		list.items.set([padaria, feira, pagamento]);
		await fixture.whenStable();

		const rows = Array.from(element.querySelectorAll('tr[mat-row]'));
		expect(rows.map((row) => row.classList.contains('same-date'))).toEqual([true, false, false]);
	});

	it('should mark the transactions of the same day, with and without a time', async () => {
		list.items.set([
			{ ...feira, date: '2026-09-24T15:30:00Z' },
			{ ...pagamento, date: '2026-09-24' },
		]);
		await fixture.whenStable();

		const rows = Array.from(element.querySelectorAll('tr[mat-row]'));
		expect(rows.map((row) => row.classList.contains('same-date'))).toEqual([true, false]);
	});

	describe.each(['America/Sao_Paulo', 'UTC', 'Asia/Tokyo'])('in the time zone %s (SC-016)', (zone) => {
		beforeEach(() => vi.stubEnv('TZ', zone));
		afterEach(() => vi.unstubAllEnvs());

		it('should show the day of the API, with and without a time, in the column and in the checkbox', async () => {
			list.items.set([
				{ ...feira, date: '2026-09-01' },
				{ ...pagamento, date: '2026-12-31T00:00:00Z' },
			]);
			await fixture.whenStable();

			expect(column('date')).toEqual(['01/09/2026', '31/12/2026']);
			expect(
				Array.from(element.querySelectorAll('tr[mat-row] input[type="checkbox"]')).map((box) =>
					box.getAttribute('aria-label'),
				),
			).toEqual(['Selecionar Feira de 01/09/2026', 'Selecionar Salário de 31/12/2026']);
		});
	});

	it('should say when there are no transactions', async () => {
		list.items.set([]);
		list.total.set(0);
		await fixture.whenStable();

		expect(noDataRow()).toBe('Nenhuma transação encontrada.');
	});

	describe('when the first batch of the transactions', () => {
		it('loads, should show a spinner instead of the rows', async () => {
			list.items.set([]);
			list.total.set(0);
			list.firstLoading.set(true);
			await fixture.whenStable();

			expect(column('description')).toEqual([]);
			expect(element.querySelector('td[colspan] mat-progress-spinner')).not.toBeNull();
		});

		it('fails, should say so instead of the rows', async () => {
			list.items.set([]);
			list.total.set(0);
			list.error.set(true);
			await fixture.whenStable();

			expect(column('description')).toEqual([]);
			expect(noDataRow()).toBe('Não foi possível carregar as transações.');
		});
	});

	describe.each([
		['the categories', () => categories],
		['the accounts', () => accounts],
	] as const)('when %s', (_, source) => {
		it('load, should show a spinner instead of the rows', async () => {
			source().set(loading);
			await fixture.whenStable();

			expect(column('description')).toEqual([]);
			expect(element.querySelector('td[colspan] mat-progress-spinner')).not.toBeNull();
		});

		it('fail, should say so instead of the rows', async () => {
			source().set(failed);
			await fixture.whenStable();

			expect(column('description')).toEqual([]);
			expect(noDataRow()).toBe('Não foi possível carregar as transações.');
		});
	});

	describe('when reloading', () => {
		function spinner() {
			return element.querySelector('td[colspan] mat-progress-spinner');
		}

		it('the categories, should keep the rows in sight, without a spinner', async () => {
			categories.set({ status: 'reloading', value: [mercado, salario] });
			await fixture.whenStable();

			expect(column('description')).toEqual(['Feira', 'Salário']);
			expect(spinner()).toBeNull();
		});

		it('an empty list, should show a spinner instead of the empty message', async () => {
			list.items.set([]);
			list.total.set(0);
			await fixture.whenStable();
			list.firstLoading.set(true);
			await fixture.whenStable();

			expect(spinner()).not.toBeNull();
			expect(noDataRow()).toBe('');
		});

		it('after an error, should show a spinner instead of the error message', async () => {
			list.items.set([]);
			list.total.set(0);
			list.error.set(true);
			await fixture.whenStable();
			list.error.set(false);
			list.firstLoading.set(true);
			await fixture.whenStable();

			expect(spinner()).not.toBeNull();
			expect(noDataRow()).toBe('');
		});
	});

	it('should show the description and the category name as plain text', async () => {
		const markup = buildCategory({ id: MERCADO_ID, name: '<b>teste</b>' });
		list.items.set([{ ...feira, description: '<b>teste</b>' }]);
		categories.set({ status: 'resolved', value: [markup] });
		await fixture.whenStable();

		const description = element.querySelector('tr[mat-row] .mat-column-description')!;
		const chip = element.querySelector('tr[mat-row] .mat-column-category mat-chip')!;
		expect(description.textContent).toContain('<b>teste</b>');
		expect(chip.textContent).toContain('<b>teste</b>');
		expect(description.querySelector('b')).toBeNull();
		expect(chip.querySelector('b')).toBeNull();
	});

	it('should emit the transaction to edit or delete', () => {
		const edit = vi.fn();
		const remove = vi.fn();
		fixture.componentInstance.edit.subscribe(edit);
		fixture.componentInstance.delete.subscribe(remove);

		rowButton(1, 'Editar').click();
		rowButton(0, 'Excluir').click();

		expect(edit).toHaveBeenCalledWith(pagamento);
		expect(remove).toHaveBeenCalledWith(feira);
	});

	describe('while a transaction is being deleted', () => {
		beforeEach(async () => {
			fixture.componentRef.setInput('deleting', new Set([feira.id]));
			await fixture.whenStable();
		});

		function spinnerIn(button: HTMLButtonElement) {
			return button.querySelector('mat-progress-spinner');
		}

		it('should disable its "Excluir" and "Editar", show a spinner in "Excluir" and emit nothing', () => {
			const edit = vi.fn();
			const remove = vi.fn();
			fixture.componentInstance.edit.subscribe(edit);
			fixture.componentInstance.delete.subscribe(remove);

			rowButton(0, 'Excluir').click();
			rowButton(0, 'Editar').click();

			expect(rowButton(0, 'Excluir').getAttribute('aria-disabled')).toBe('true');
			expect(rowButton(0, 'Editar').getAttribute('aria-disabled')).toBe('true');
			expect(spinnerIn(rowButton(0, 'Excluir'))).not.toBeNull();
			expect(remove).not.toHaveBeenCalled();
			expect(edit).not.toHaveBeenCalled();
		});

		it('should leave the other rows as they are', () => {
			const edit = vi.fn();
			const remove = vi.fn();
			fixture.componentInstance.edit.subscribe(edit);
			fixture.componentInstance.delete.subscribe(remove);

			expect(rowButton(1, 'Excluir').getAttribute('aria-disabled')).toBeNull();
			expect(rowButton(1, 'Editar').getAttribute('aria-disabled')).toBeNull();
			expect(spinnerIn(rowButton(1, 'Excluir'))).toBeNull();

			rowButton(1, 'Excluir').click();
			rowButton(1, 'Editar').click();

			expect(remove).toHaveBeenCalledWith(pagamento);
			expect(edit).toHaveBeenCalledWith(pagamento);
		});
	});

	describe('selecting', () => {
		const feiraLabel = 'Selecionar Feira de 24/09/2026';
		const pagamentoLabel = 'Selecionar Salário de 05/09/2026';

		function headerCheckbox() {
			return element.querySelector<HTMLInputElement>('th input[type="checkbox"]')!;
		}

		function rowCheckbox(label: string) {
			return element.querySelector<HTMLInputElement>(`tr[mat-row] input[aria-label="${label}"]`)!;
		}

		function rowCheckboxes() {
			return Array.from(element.querySelectorAll<HTMLInputElement>('tr[mat-row] input[type="checkbox"]'));
		}

		function tooltip(target: HTMLElement) {
			return fixture.debugElement
				.queryAll(By.directive(MatTooltip))
				.find((el) => el.nativeElement === target)!
				.injector.get(MatTooltip).message;
		}

		it('should put a checkbox of each row, named after its description and date, in the first column (FR-022, FR-047)', () => {
			expect(element.querySelector('th')!.classList.contains('mat-column-select')).toBe(true);
			expect(rowCheckboxes().map((box) => box.getAttribute('aria-label'))).toEqual([feiraLabel, pagamentoLabel]);
			expect(
				Array.from(element.querySelectorAll('tr[mat-row]')).every((row) =>
					row.querySelector('td')!.classList.contains('mat-column-select'),
				),
			).toBe(true);
		});

		it('should name the checkbox after the description as it is, with no stand-in for it (FR-047)', async () => {
			list.items.set([{ ...feira, description: 'Mercado' }]);
			await fixture.whenStable();

			expect(rowCheckboxes().map((box) => box.getAttribute('aria-label'))).toEqual(['Selecionar Mercado de 24/09/2026']);
		});

		it('should check the rows that are selected', async () => {
			selection.toggle(PAGAMENTO_ID);
			await fixture.whenStable();

			expect(rowCheckboxes().map((box) => box.checked)).toEqual([false, true]);
		});

		it('should select and unselect a row with its checkbox', async () => {
			rowCheckbox(feiraLabel).click();
			await fixture.whenStable();
			expect(selection.isSelected(FEIRA_ID)).toBe(true);
			expect(rowCheckbox(feiraLabel).checked).toBe(true);

			rowCheckbox(feiraLabel).click();
			await fixture.whenStable();
			expect(selection.isSelected(FEIRA_ID)).toBe(false);
		});

		it('should not select a row when it is clicked outside the checkbox', async () => {
			element.querySelector<HTMLElement>('tr[mat-row] .mat-column-description')!.click();
			element.querySelector<HTMLElement>('tr[mat-row]')!.click();
			await fixture.whenStable();

			expect(selection.count(22)).toBe(0);
		});

		it('should name the checkbox of the header after what its next click does, and say it in the tooltip', () => {
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar as 2 carregadas');
			expect(headerCheckbox().checked).toBe(false);
			expect(headerCheckbox().indeterminate).toBe(false);
			expect(tooltip(element.querySelector<HTMLElement>('th mat-checkbox')!)).toBe('Selecionar as 2 carregadas');
		});

		it('should select the loaded rows on the first click on the header, then all of the list, then none (FR-023)', async () => {
			headerCheckbox().click();
			await fixture.whenStable();
			expect(rowCheckboxes().map((box) => box.checked)).toEqual([true, true]);
			expect(selection.count(22)).toBe(2);
			expect(headerCheckbox().indeterminate).toBe(true);
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar todas as 22');

			headerCheckbox().click();
			await fixture.whenStable();
			expect(selection.count(22)).toBe(22);
			expect(headerCheckbox().checked).toBe(true);
			expect(headerCheckbox().indeterminate).toBe(false);
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Desmarcar todas');

			headerCheckbox().click();
			await fixture.whenStable();
			expect(selection.count(22)).toBe(0);
			expect(rowCheckboxes().map((box) => box.checked)).toEqual([false, false]);
			expect(headerCheckbox().checked).toBe(false);
		});

		it('should be checked by the first click when the whole list is loaded (scenario 11)', async () => {
			list.total.set(2);
			await fixture.whenStable();
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar todas as 2');

			headerCheckbox().click();
			await fixture.whenStable();

			expect(headerCheckbox().checked).toBe(true);
			expect(headerCheckbox().indeterminate).toBe(false);
		});

		it('should disable the checkbox of the header without rows, also when a list of names is missing', async () => {
			list.items.set([]);
			list.total.set(0);
			await fixture.whenStable();
			expect(headerCheckbox().disabled).toBe(true);

			list.items.set([feira, pagamento]);
			list.total.set(22);
			categories.set(failed);
			await fixture.whenStable();
			expect(headerCheckbox().disabled).toBe(true);
		});

		it('should not make the select column sortable', () => {
			expect(
				element.querySelector('th.mat-column-select mat-sort-header, th.mat-column-select [mat-sort-header]'),
			).toBeNull();
			expect(element.querySelector('th.mat-column-select')!.getAttribute('aria-sort')).toBeNull();
		});
	});

	describe('sorting by the columns', () => {
		let sorts: Sort[];

		beforeEach(() => {
			sorts = [];
			fixture.componentInstance.sort.subscribe((sort) => sorts.push(sort));
		});

		function sortHeader(label: string) {
			return Array.from(element.querySelectorAll<HTMLElement>('th.mat-sort-header')).find(
				(th) => th.textContent?.trim() === label,
			)!;
		}

		function ariaSorts() {
			return Array.from(element.querySelectorAll('th')).map((th) => th.getAttribute('aria-sort'));
		}

		async function clickHeader(label: string) {
			sortHeader(label).click();
			await fixture.whenStable();
		}

		it('should show the direction of the sort on its header only', () => {
			// select, Data, Descrição, Categoria, Conta, Valor, actions
			expect(ariaSorts()).toEqual([null, 'descending', 'none', 'none', 'none', 'none', null]);
		});

		it('should follow the sort it is given', async () => {
			fixture.componentRef.setInput('sort', { active: 'accountName', direction: 'asc' });
			await fixture.whenStable();

			expect(ariaSorts()).toEqual([null, 'none', 'none', 'none', 'ascending', 'none', null]);
		});

		it('should invert the direction of the column in use', async () => {
			await clickHeader('Data');
			expect(sorts.at(-1)).toEqual({ active: 'date', direction: 'asc' });
			expect(ariaSorts()[1]).toBe('ascending');

			await clickHeader('Data');
			expect(sorts.at(-1)).toEqual({ active: 'date', direction: 'desc' });
		});

		it.each([
			['Descrição', 'description', 'asc'],
			['Categoria', 'categoryName', 'asc'],
			['Conta', 'accountName', 'asc'],
			['Valor', 'value', 'desc'],
		])('should sort by "%s" (the API field %s) first %sending (FR-027)', async (label, active, direction) => {
			await clickHeader(label);

			expect(sorts).toEqual([{ active, direction }]);
		});

		it('should go back to "Data" from the most recent (FR-027)', async () => {
			fixture.componentRef.setInput('sort', { active: 'value', direction: 'desc' });
			await fixture.whenStable();

			await clickHeader('Data');

			expect(sorts).toEqual([{ active: 'date', direction: 'desc' }]);
		});

		it('should never leave the table without a sort', async () => {
			await clickHeader('Valor');
			await clickHeader('Valor');
			await clickHeader('Valor');

			expect(sorts.map((sort) => sort.direction)).toEqual(['desc', 'asc', 'desc']);
			expect(sorts.every((sort) => sort.active === 'value')).toBe(true);
		});

		it('should not sort by the actions column', async () => {
			const actions = element.querySelector<HTMLElement>('th.mat-column-actions')!;
			actions.click();
			await fixture.whenStable();

			expect(sorts).toEqual([]);
			expect(actions.getAttribute('aria-sort')).toBeNull();
		});

		it.each(['Data', 'Descrição', 'Categoria', 'Conta', 'Valor'])(
			'should describe the action of "%s" for assistive technologies (FR-028)',
			(label) => {
				const button = sortHeader(label).querySelector('.mat-sort-header-container')!;
				const describedBy = button.getAttribute('aria-describedby')!.split(' ');

				expect(describedBy.map((id) => document.getElementById(id)?.textContent?.trim())).toContain(`Ordenar por ${label}`);
			},
		);
	});

	it('should keep the header of the columns fixed while the rows scroll (FR-030)', () => {
		const cells = Array.from(element.querySelectorAll<HTMLElement>('tr[mat-header-row] th'));

		expect(cells).toHaveLength(7);
		expect(cells.every((cell) => cell.classList.contains('mat-mdc-table-sticky'))).toBe(true);
		expect(cells.every((cell) => cell.style.top === '0px')).toBe(true);
	});

	it('should keep the rows when the list loads more of them (FR-014)', async () => {
		list.items.set([feira, pagamento, buildTransaction({ id: PADARIA_ID, description: 'Padaria' })]);
		await fixture.whenStable();

		expect(column('description')).toEqual(['Feira', 'Salário', 'Padaria']);
	});
});
