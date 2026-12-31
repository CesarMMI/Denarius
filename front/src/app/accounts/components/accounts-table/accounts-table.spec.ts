import { registerLocaleData } from '@angular/common';
import { provideLocale } from '../../../core/providers/locale.providers';
import localePt from '@angular/common/locales/pt';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Sort } from '@angular/material/sort';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { Account } from '../../../shared/accounts/account';
import { listSelection, ListSelection } from '../../../shared/paging/list-selection';
import { AccountsTable } from './accounts-table';

registerLocaleData(localePt);

describe('AccountsTable', () => {
	const corrente = buildAccount({
		id: 'corrente',
		name: 'Conta corrente',
		color: '#1E88E5',
		currentBalance: 1200.5,
		balance: -1842.55,
		monthBalance: -300,
		canDelete: false,
	});
	const carteira = buildAccount({ id: 'carteira', name: 'Carteira', color: '#F6BF26' });
	const poupanca = buildAccount({
		id: 'poupanca',
		name: 'Poupança',
		color: '#43A047',
		currentBalance: -10,
		balance: 8600,
		monthBalance: 100,
		canDelete: false,
	});

	let fixture: ComponentFixture<AccountsTable>;
	let element: HTMLElement;
	let selection: ListSelection;
	/** What the table reads of the list of the page; the list is a longer one, of which these are the loaded rows. */
	let list: {
		items: WritableSignal<Account[]>;
		total: WritableSignal<number>;
		firstLoading: WritableSignal<boolean>;
		error: WritableSignal<boolean>;
	};

	beforeEach(async () => {
		TestBed.configureTestingModule({ providers: [provideLocale(), provideRouter([])] });
		selection = TestBed.runInInjectionContext(() => listSelection(() => 0));
		list = {
			items: signal([corrente, carteira, poupanca]),
			total: signal(23),
			firstLoading: signal(false),
			error: signal(false),
		};

		fixture = TestBed.createComponent(AccountsTable);
		element = fixture.nativeElement;
		fixture.componentRef.setInput('list', list);
		fixture.componentRef.setInput('selection', selection);
		fixture.componentRef.setInput('sort', { active: 'name', direction: 'asc' });
		fixture.componentRef.setInput('month', new Date(2026, 8, 1));
		await fixture.whenStable();
	});

	function headers() {
		return Array.from(element.querySelectorAll('th')).map((cell) => cell.textContent?.trim());
	}

	function cells(name: string) {
		return Array.from(element.querySelectorAll<HTMLElement>(`tr[mat-row] .mat-column-${name}`));
	}

	function column(name: string) {
		return cells(name).map((cell) => cell.textContent?.trim());
	}

	function noDataRow() {
		return element.querySelector('td[colspan]')?.textContent?.trim();
	}

	function tooltip(button: HTMLElement) {
		return fixture.debugElement
			.queryAll(By.directive(MatTooltip))
			.find((el) => el.nativeElement === button)!
			.injector.get(MatTooltip).message;
	}

	function rowButton(row: number, label: 'Editar' | 'Excluir') {
		return element.querySelectorAll<HTMLButtonElement>(`tr[mat-row] button[aria-label="${label}"]`)[row];
	}

	it('should show the name and the three balances, in this order', () => {
		expect(headers()).toEqual(['', 'Nome', 'Saldo atual', 'Saldo no fim do mês', 'Movimento do mês', '']);
	});

	it('should list the accounts as chips in their colors', () => {
		expect(column('name')).toEqual(['Conta corrente', 'Carteira', 'Poupança']);
		expect(
			fixture.debugElement.queryAll(By.directive(MatChipColor)).map((chip) => chip.injector.get(MatChipColor).color()),
		).toEqual(['#1E88E5', '#F6BF26', '#43A047']);
	});

	it('should show the balances in BRL, the negative ones in red', () => {
		expect(column('currentBalance')[0]).toContain('1.200,50');
		expect(column('balance')[0]).toContain('1.842,55');
		expect(column('monthBalance')[2]).toContain('100,00');

		const negatives = (name: string) => cells(name).map((cell) => cell.classList.contains('negative'));
		expect(negatives('currentBalance')).toEqual([false, false, true]);
		expect(negatives('balance')).toEqual([true, false, false]);
		expect(negatives('monthBalance')).toEqual([false, false, false]);
	});

	it('should show in green only a positive month movement, never a balance (FR-006, FR-007)', () => {
		const positives = (name: string) => cells(name).map((cell) => cell.classList.contains('positive'));

		// Negative, zero and positive.
		expect(positives('monthBalance')).toEqual([false, false, true]);
		expect(positives('currentBalance')).toEqual([false, false, false]);
		expect(positives('balance')).toEqual([false, false, false]);
	});

	it('should show the three values in the fixed-width font (FR-010)', () => {
		for (const name of ['currentBalance', 'balance', 'monthBalance']) {
			expect(cells(name).map((cell) => cell.classList.contains('figure'))).toEqual([true, true, true]);
		}
	});

	it('should link the month movement to the transactions of the account in that month', async () => {
		const href = () => cells('monthBalance')[1].querySelector('a')!.getAttribute('href');
		expect(href()).toBe('/transactions?accountId=carteira&month=2026-09');

		fixture.componentRef.setInput('month', new Date(2027, 0, 1));
		await fixture.whenStable();
		expect(href()).toBe('/transactions?accountId=carteira&month=2027-01');
	});

	it('should show a name with markup as plain text in the chip', async () => {
		list.items.set([buildAccount({ id: 'markup', name: '<b>teste</b>' })]);
		await fixture.whenStable();

		const chip = element.querySelector('tr[mat-row] mat-chip')!;
		expect(chip.textContent?.trim()).toBe('<b>teste</b>');
		expect(chip.querySelector('b')).toBeNull();
	});

	it('should show a spinner while the first batch loads', async () => {
		list.items.set([]);
		list.total.set(0);
		list.firstLoading.set(true);
		await fixture.whenStable();

		expect(element.querySelector('td[colspan] mat-progress-spinner')).not.toBeNull();
	});

	it('should say when the accounts fail to load', async () => {
		list.items.set([]);
		list.total.set(0);
		list.error.set(true);
		await fixture.whenStable();

		expect(column('name')).toEqual([]);
		expect(noDataRow()).toBe('Não foi possível carregar as contas.');
	});

	it('should say when there are no accounts', async () => {
		list.items.set([]);
		list.total.set(0);
		await fixture.whenStable();

		expect(noDataRow()).toBe('Nenhuma conta encontrada.');
	});

	it('should emit the account to edit or delete', () => {
		const edit = vi.fn();
		const remove = vi.fn();
		fixture.componentInstance.edit.subscribe(edit);
		fixture.componentInstance.delete.subscribe(remove);

		rowButton(2, 'Editar').click();
		rowButton(1, 'Excluir').click();

		expect(edit).toHaveBeenCalledWith(poupanca);
		expect(remove).toHaveBeenCalledWith(carteira);
	});

	it('should let an account with transactions be deleted like the others (FR-020)', () => {
		const remove = vi.fn();
		fixture.componentInstance.delete.subscribe(remove);
		const [withTransactions, withoutTransactions] = [rowButton(0, 'Excluir'), rowButton(1, 'Excluir')];

		withTransactions.click();

		expect(remove).toHaveBeenCalledExactlyOnceWith(corrente);
		expect(withTransactions.getAttribute('aria-disabled')).toBeNull();
		expect(withoutTransactions.getAttribute('aria-disabled')).toBeNull();
		expect(tooltip(withTransactions)).toBe('Excluir');
		expect(tooltip(withoutTransactions)).toBe('Excluir');
		expect(tooltip(rowButton(0, 'Editar'))).toBe('Editar');
	});

	it('should block the row of an account being deleted, with a spinner in "Excluir"', async () => {
		fixture.componentRef.setInput('deleting', new Set([carteira.id]));
		await fixture.whenStable();
		const edit = vi.fn();
		const remove = vi.fn();
		fixture.componentInstance.edit.subscribe(edit);
		fixture.componentInstance.delete.subscribe(remove);

		rowButton(1, 'Excluir').click();
		rowButton(1, 'Editar').click();

		expect(rowButton(1, 'Excluir').getAttribute('aria-disabled')).toBe('true');
		expect(rowButton(1, 'Editar').getAttribute('aria-disabled')).toBe('true');
		expect(rowButton(1, 'Excluir').querySelector('mat-progress-spinner')).not.toBeNull();
		expect(remove).not.toHaveBeenCalled();
		expect(edit).not.toHaveBeenCalled();
		expect(rowButton(2, 'Editar').getAttribute('aria-disabled')).toBeNull();
	});

	describe('selecting', () => {
		function headerCheckbox() {
			return element.querySelector<HTMLInputElement>('th input[type="checkbox"]')!;
		}

		function rowCheckbox(name: string) {
			return element.querySelector<HTMLInputElement>(`tr[mat-row] input[aria-label="Selecionar ${name}"]`)!;
		}

		function rowCheckboxes() {
			return Array.from(element.querySelectorAll<HTMLInputElement>('tr[mat-row] input[type="checkbox"]'));
		}

		it('should put a checkbox of each row, named after it, in the first column', () => {
			expect(Array.from(element.querySelectorAll('th')).map((th) => th.classList.contains('mat-column-select'))[0]).toBe(
				true,
			);
			expect(rowCheckboxes().map((box) => box.getAttribute('aria-label'))).toEqual([
				'Selecionar Conta corrente',
				'Selecionar Carteira',
				'Selecionar Poupança',
			]);
			expect(
				Array.from(element.querySelectorAll('tr[mat-row]')).every((row) =>
					row.querySelector('td')!.classList.contains('mat-column-select'),
				),
			).toBe(true);
		});

		it('should check the rows that are selected', async () => {
			selection.toggle('carteira');
			await fixture.whenStable();

			expect(rowCheckboxes().map((box) => box.checked)).toEqual([false, true, false]);
		});

		it('should select and unselect a row with its checkbox', async () => {
			rowCheckbox('Conta corrente').click();
			await fixture.whenStable();
			expect(selection.isSelected('corrente')).toBe(true);
			expect(rowCheckbox('Conta corrente').checked).toBe(true);

			rowCheckbox('Conta corrente').click();
			await fixture.whenStable();
			expect(selection.isSelected('corrente')).toBe(false);
		});

		it('should not select a row when it is clicked outside the checkbox', async () => {
			element.querySelector<HTMLElement>('tr[mat-row] .mat-column-name')!.click();
			element.querySelector<HTMLElement>('tr[mat-row]')!.click();
			await fixture.whenStable();

			expect(selection.count(23)).toBe(0);
		});

		it('should name the checkbox of the header after what its next click does, and say it in the tooltip', () => {
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar as 3 carregadas');
			expect(headerCheckbox().checked).toBe(false);
			expect(headerCheckbox().indeterminate).toBe(false);
			expect(tooltip(element.querySelector<HTMLElement>('th mat-checkbox')!)).toBe('Selecionar as 3 carregadas');
		});

		it('should show the header partly checked with some rows selected (FR-023)', async () => {
			selection.toggle('corrente');
			await fixture.whenStable();

			expect(headerCheckbox().indeterminate).toBe(true);
			expect(headerCheckbox().checked).toBe(false);
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar as 3 carregadas');
		});

		it('should select the loaded rows on the first click on the header, then all of the list, then none', async () => {
			headerCheckbox().click();
			await fixture.whenStable();
			expect(rowCheckboxes().map((box) => box.checked)).toEqual([true, true, true]);
			expect(selection.count(23)).toBe(3);
			expect(headerCheckbox().indeterminate).toBe(true);
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar todas as 23');

			headerCheckbox().click();
			await fixture.whenStable();
			expect(selection.count(23)).toBe(23);
			expect(headerCheckbox().checked).toBe(true);
			expect(headerCheckbox().indeterminate).toBe(false);
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Desmarcar todas');

			headerCheckbox().click();
			await fixture.whenStable();
			expect(selection.count(23)).toBe(0);
			expect(rowCheckboxes().map((box) => box.checked)).toEqual([false, false, false]);
			expect(headerCheckbox().checked).toBe(false);
		});

		it('should be checked by the first click when the whole list is loaded (scenario 11)', async () => {
			list.total.set(3);
			await fixture.whenStable();
			expect(headerCheckbox().getAttribute('aria-label')).toBe('Selecionar todas as 3');

			headerCheckbox().click();
			await fixture.whenStable();

			expect(headerCheckbox().checked).toBe(true);
			expect(headerCheckbox().indeterminate).toBe(false);
		});

		it('should disable the checkbox of the header without rows', async () => {
			list.items.set([]);
			list.total.set(0);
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
			return Array.from(element.querySelectorAll<HTMLElement>('th[mat-sort-header], th.mat-sort-header')).find(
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
			// select, Nome, Saldo atual, Saldo no fim do mês, Movimento do mês, actions
			expect(ariaSorts()).toEqual([null, 'ascending', 'none', 'none', 'none', null]);
		});

		it('should follow the sort it is given', async () => {
			fixture.componentRef.setInput('sort', { active: 'balance', direction: 'desc' });
			await fixture.whenStable();

			expect(ariaSorts()).toEqual([null, 'none', 'none', 'descending', 'none', null]);
		});

		it('should invert the direction of the column in use', async () => {
			await clickHeader('Nome');
			expect(sorts.at(-1)).toEqual({ active: 'name', direction: 'desc' });
			expect(ariaSorts()[1]).toBe('descending');

			await clickHeader('Nome');
			expect(sorts.at(-1)).toEqual({ active: 'name', direction: 'asc' });
		});

		it.each([
			['Saldo atual', 'currentBalance'],
			['Saldo no fim do mês', 'balance'],
			['Movimento do mês', 'monthBalance'],
		])('should sort by "%s" from the largest to the smallest', async (label, active) => {
			await clickHeader(label);

			expect(sorts).toEqual([{ active, direction: 'desc' }]);
		});

		it('should go back to "Nome" from A to Z (FR-027)', async () => {
			fixture.componentRef.setInput('sort', { active: 'balance', direction: 'desc' });
			await fixture.whenStable();

			await clickHeader('Nome');

			expect(sorts).toEqual([{ active: 'name', direction: 'asc' }]);
		});

		it('should never leave the table without a sort', async () => {
			await clickHeader('Nome');
			await clickHeader('Nome');
			await clickHeader('Nome');

			expect(sorts.map((sort) => sort.direction)).toEqual(['desc', 'asc', 'desc']);
			expect(sorts.every((sort) => sort.active === 'name')).toBe(true);
		});

		it('should not sort by the actions column', async () => {
			const actions = element.querySelector<HTMLElement>('th.mat-column-actions')!;
			actions.click();
			await fixture.whenStable();

			expect(sorts).toEqual([]);
			expect(actions.getAttribute('aria-sort')).toBeNull();
		});

		it.each([
			['Nome', 'Ordenar por Nome'],
			['Saldo atual', 'Ordenar por Saldo atual'],
			['Saldo no fim do mês', 'Ordenar por Saldo no fim do mês'],
			['Movimento do mês', 'Ordenar por Movimento do mês'],
		])('should describe the action of "%s" for assistive technologies', (label, description) => {
			const button = sortHeader(label).querySelector('.mat-sort-header-container')!;
			const describedBy = button.getAttribute('aria-describedby')!.split(' ');

			expect(describedBy.map((id) => document.getElementById(id)?.textContent?.trim())).toContain(description);
		});
	});

	it('should keep the header of the columns fixed while the rows scroll (FR-030)', async () => {
		await fixture.whenStable();
		const cells = Array.from(element.querySelectorAll<HTMLElement>('tr[mat-header-row] th'));

		expect(cells).toHaveLength(6);
		expect(cells.every((cell) => cell.classList.contains('mat-mdc-table-sticky'))).toBe(true);
		expect(cells.every((cell) => cell.style.top === '0px')).toBe(true);
	});
});
