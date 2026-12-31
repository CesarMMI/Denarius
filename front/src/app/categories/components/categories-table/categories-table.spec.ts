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
import { buildCategory } from '../../../shared/categories/category-fixture';
import { Category } from '../../../shared/categories/category';
import { listSelection, ListSelection } from '../../../shared/paging/list-selection';
import { CategoriesTable } from './categories-table';

registerLocaleData(localePt);

describe('CategoriesTable', () => {
	const mercado = buildCategory({
		id: 'mercado',
		name: 'Mercado',
		color: '#43A047',
		transactionCount: 14,
		balance: -1842.55,
		canDelete: false,
	});
	const educacao = buildCategory({
		id: 'educacao',
		name: 'Educação',
		color: '#F6BF26',
		transactionCount: 0,
		balance: 0,
	});
	const salario = buildCategory({
		id: 'salario',
		name: 'Salário',
		color: '#1E88E5',
		transactionCount: 1,
		balance: 8600,
		canDelete: false,
	});

	let fixture: ComponentFixture<CategoriesTable>;
	let element: HTMLElement;
	let selection: ListSelection;
	/** What the table reads of the list of the page; the list is a longer one, of which these are the loaded rows. */
	let list: {
		items: WritableSignal<Category[]>;
		total: WritableSignal<number>;
		firstLoading: WritableSignal<boolean>;
		error: WritableSignal<boolean>;
	};

	beforeEach(async () => {
		TestBed.configureTestingModule({ providers: [provideLocale(), provideRouter([])] });
		selection = TestBed.runInInjectionContext(() => listSelection(() => 0));
		list = {
			items: signal([mercado, educacao, salario]),
			total: signal(23),
			firstLoading: signal(false),
			error: signal(false),
		};

		fixture = TestBed.createComponent(CategoriesTable);
		element = fixture.nativeElement;
		fixture.componentRef.setInput('list', list);
		fixture.componentRef.setInput('selection', selection);
		fixture.componentRef.setInput('month', null);
		fixture.componentRef.setInput('sort', { active: 'name', direction: 'asc' });
		await fixture.whenStable();
	});

	function column(name: string) {
		return Array.from(element.querySelectorAll(`tr[mat-row] .mat-column-${name}`)).map((cell) =>
			cell.textContent?.trim(),
		);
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

	it('should list the categories as chips in their colors, with their counts and balances', () => {
		expect(column('name')).toEqual(['Mercado', 'Educação', 'Salário']);
		expect(
			fixture.debugElement.queryAll(By.directive(MatChipColor)).map((chip) => chip.injector.get(MatChipColor).color()),
		).toEqual(['#43A047', '#F6BF26', '#1E88E5']);
		expect(column('transactionCount')).toEqual(['14', '0', '1']);

		const [negative, zero, positive] = Array.from(element.querySelectorAll('tr[mat-row] .mat-column-balance'));
		expect(negative.textContent).toContain('1.842,55');
		// The balance of a category is a movement: green when money came in, and never red.
		expect(negative.classList).not.toContain('negative');
		expect(negative.classList).not.toContain('positive');
		expect(zero.classList).not.toContain('negative');
		expect(zero.classList).not.toContain('positive');
		expect(positive.classList).toContain('positive');
		expect(positive.classList).not.toContain('negative');
	});

	it('should show the count and the balance in the fixed-width font (FR-010)', () => {
		for (const name of ['transactionCount', 'balance']) {
			const cells = Array.from(element.querySelectorAll(`tr[mat-row] .mat-column-${name}`));
			expect(cells.map((cell) => cell.classList.contains('figure'))).toEqual([true, true, true]);
		}
	});

	it('should show a name with markup as plain text in the chip', async () => {
		list.items.set([buildCategory({ id: 'markup', name: '<b>teste</b>' })]);
		await fixture.whenStable();

		const chip = element.querySelector('tr[mat-row] mat-chip')!;
		expect(chip.textContent?.trim()).toBe('<b>teste</b>');
		expect(chip.querySelector('b')).toBeNull();
	});

	it('should link the count to the transactions of the category', () => {
		expect(element.querySelector('tr[mat-row] a')!.getAttribute('href')).toBe('/transactions?categoryId=mercado');
	});

	it('should link the count to the transactions of the category in the month chosen', async () => {
		const href = () => element.querySelector('tr[mat-row] a')!.getAttribute('href');

		fixture.componentRef.setInput('month', new Date(2026, 2, 1));
		await fixture.whenStable();
		expect(href()).toBe('/transactions?categoryId=mercado&month=2026-03');

		fixture.componentRef.setInput('month', null);
		await fixture.whenStable();
		expect(href()).toBe('/transactions?categoryId=mercado');
	});

	it('should show a spinner while the first batch loads', async () => {
		list.items.set([]);
		list.total.set(0);
		list.firstLoading.set(true);
		await fixture.whenStable();

		expect(element.querySelector('td[colspan] mat-progress-spinner')).not.toBeNull();
	});

	it('should say when the categories fail to load', async () => {
		list.items.set([]);
		list.total.set(0);
		list.error.set(true);
		await fixture.whenStable();

		expect(column('name')).toEqual([]);
		expect(noDataRow()).toBe('Não foi possível carregar as categorias.');
	});

	it('should say when there are no categories', async () => {
		list.items.set([]);
		list.total.set(0);
		await fixture.whenStable();

		expect(noDataRow()).toBe('Nenhuma categoria encontrada.');
	});

	it('should emit the category to edit or delete', () => {
		const edit = vi.fn();
		const remove = vi.fn();
		fixture.componentInstance.edit.subscribe(edit);
		fixture.componentInstance.delete.subscribe(remove);

		rowButton(2, 'Editar').click();
		rowButton(1, 'Excluir').click();

		expect(edit).toHaveBeenCalledWith(salario);
		expect(remove).toHaveBeenCalledWith(educacao);
	});

	it('should let a category with transactions be deleted like the others (FR-027)', () => {
		const remove = vi.fn();
		fixture.componentInstance.delete.subscribe(remove);
		const [withTransactions, withoutTransactions] = [rowButton(0, 'Excluir'), rowButton(1, 'Excluir')];

		withTransactions.click();

		expect(remove).toHaveBeenCalledExactlyOnceWith(mercado);
		expect(withTransactions.getAttribute('aria-disabled')).toBeNull();
		expect(withoutTransactions.getAttribute('aria-disabled')).toBeNull();
		expect(tooltip(withTransactions)).toBe('Excluir');
		expect(tooltip(withoutTransactions)).toBe('Excluir');
	});

	it('should show "Editar" as the tooltip of the edit button', () => {
		expect(tooltip(rowButton(0, 'Editar'))).toBe('Editar');
	});

	describe('while a category is being deleted', () => {
		const pets = buildCategory({ id: 'pets', name: 'Pets', canDelete: true });

		beforeEach(async () => {
			list.items.set([mercado, educacao, pets]);
			fixture.componentRef.setInput('deleting', new Set([educacao.id]));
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

			rowButton(1, 'Excluir').click();
			rowButton(1, 'Editar').click();

			expect(rowButton(1, 'Excluir').getAttribute('aria-disabled')).toBe('true');
			expect(rowButton(1, 'Editar').getAttribute('aria-disabled')).toBe('true');
			expect(spinnerIn(rowButton(1, 'Excluir'))).not.toBeNull();
			expect(remove).not.toHaveBeenCalled();
			expect(edit).not.toHaveBeenCalled();
		});

		it('should leave the other rows as they are', () => {
			const edit = vi.fn();
			const remove = vi.fn();
			fixture.componentInstance.edit.subscribe(edit);
			fixture.componentInstance.delete.subscribe(remove);

			expect(rowButton(2, 'Excluir').getAttribute('aria-disabled')).toBeNull();
			expect(rowButton(2, 'Editar').getAttribute('aria-disabled')).toBeNull();
			expect(spinnerIn(rowButton(2, 'Excluir'))).toBeNull();
			expect(spinnerIn(rowButton(0, 'Excluir'))).toBeNull();
			expect(rowButton(0, 'Excluir').getAttribute('aria-disabled')).toBeNull();
			expect(tooltip(rowButton(0, 'Excluir'))).toBe('Excluir');
			expect(tooltip(rowButton(1, 'Excluir'))).toBe('Excluir');
			expect(tooltip(rowButton(2, 'Excluir'))).toBe('Excluir');

			rowButton(2, 'Excluir').click();
			rowButton(0, 'Editar').click();

			expect(remove).toHaveBeenCalledWith(pets);
			expect(edit).toHaveBeenCalledWith(mercado);
		});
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
				'Selecionar Mercado',
				'Selecionar Educação',
				'Selecionar Salário',
			]);
			expect(
				Array.from(element.querySelectorAll('tr[mat-row]')).every((row) =>
					row.querySelector('td')!.classList.contains('mat-column-select'),
				),
			).toBe(true);
		});

		it('should check the rows that are selected', async () => {
			selection.toggle('educacao');
			await fixture.whenStable();

			expect(rowCheckboxes().map((box) => box.checked)).toEqual([false, true, false]);
		});

		it('should select and unselect a row with its checkbox', async () => {
			rowCheckbox('Mercado').click();
			await fixture.whenStable();
			expect(selection.isSelected('mercado')).toBe(true);
			expect(rowCheckbox('Mercado').checked).toBe(true);

			rowCheckbox('Mercado').click();
			await fixture.whenStable();
			expect(selection.isSelected('mercado')).toBe(false);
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
			selection.toggle('mercado');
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
			// select, Nome, Transações, Saldo, actions
			expect(ariaSorts()).toEqual([null, 'ascending', 'none', 'none', null]);
		});

		it('should follow the sort it is given', async () => {
			fixture.componentRef.setInput('sort', { active: 'balance', direction: 'desc' });
			await fixture.whenStable();

			expect(ariaSorts()).toEqual([null, 'none', 'none', 'descending', null]);
		});

		it('should invert the direction of the column in use', async () => {
			await clickHeader('Nome');
			expect(sorts.at(-1)).toEqual({ active: 'name', direction: 'desc' });
			expect(ariaSorts()[1]).toBe('descending');

			await clickHeader('Nome');
			expect(sorts.at(-1)).toEqual({ active: 'name', direction: 'asc' });
		});

		it.each([
			['Transações', 'transactionCount'],
			['Saldo', 'balance'],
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
			['Transações', 'Ordenar por Transações'],
			['Saldo', 'Ordenar por Saldo'],
		])('should describe the action of "%s" for assistive technologies', (label, description) => {
			const button = sortHeader(label).querySelector('.mat-sort-header-container')!;
			const describedBy = button.getAttribute('aria-describedby')!.split(' ');

			expect(describedBy.map((id) => document.getElementById(id)?.textContent?.trim())).toContain(description);
		});
	});

	it('should keep the header of the columns fixed while the rows scroll (FR-030)', async () => {
		await fixture.whenStable();
		const cells = Array.from(element.querySelectorAll<HTMLElement>('tr[mat-header-row] th'));

		expect(cells).toHaveLength(5);
		expect(cells.every((cell) => cell.classList.contains('mat-mdc-table-sticky'))).toBe(true);
		expect(cells.every((cell) => cell.style.top === '0px')).toBe(true);
	});
});
