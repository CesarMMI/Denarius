import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { MatPaginatorHarness } from '@angular/material/paginator/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatTooltipHarness } from '@angular/material/tooltip/testing';
import { provideLocale } from '../../../core/providers/locale.providers';
import { buildCategory } from '../../../shared/categories/category-fixture';
import { ImportRow, RowFilter } from '../../types/import';
import { PreviewCounts, PreviewEntry, ToggleAllState } from '../../types/preview';
import { ImportPreviewTable } from './import-preview-table';

registerLocaleData(localePt);

const MERCADO_ID = '3f2a1c4e-0000-4000-8000-0000000000a1';
const SALARIO_ID = '3f2a1c4e-0000-4000-8000-0000000000a2';

function row(overrides: Partial<ImportRow> = {}): ImportRow {
	return {
		line: 4,
		date: '2026-11-05',
		description: 'PADARIA SÃO JOÃO',
		value: -42.9,
		reason: null,
		isBalance: false,
		...overrides,
	};
}

/** The entry of the row at `index`, which sits on the file line `index + 4`. */
function entry(
	index: number,
	overrides: Partial<PreviewEntry> = {},
	rowOverrides: Partial<ImportRow> = {},
): PreviewEntry {
	return {
		index,
		row: row({ line: index + 4, ...rowOverrides }),
		selected: true,
		categoryId: MERCADO_ID,
		warnings: [],
		...overrides,
	};
}

function invalidEntry(index: number, reason: string, rowOverrides: Partial<ImportRow> = {}): PreviewEntry {
	return entry(
		index,
		{ selected: false, categoryId: null },
		{ reason, date: null, description: null, value: null, ...rowOverrides },
	);
}

function countsOf(entries: PreviewEntry[]): PreviewCounts {
	return {
		all: entries.length,
		selected: entries.filter((e) => e.selected).length,
		warning: entries.filter((e) => e.warnings.length > 0).length,
		invalid: entries.filter((e) => e.row.reason !== null).length,
	};
}

@Component({
	imports: [ImportPreviewTable],
	template: `<app-import-preview-table
		[entries]="entries()"
		[counts]="counts()"
		[toggleAll]="toggleAll()"
		[categories]="categories"
		[selectionLocked]="selectionLocked()"
		[disabled]="disabled()"
		[(filter)]="filter"
		(selectedChange)="selectedChanges.push($event)"
		(selectAll)="selectAllChanges.push($event)"
		(categoryChange)="categoryChanges.push($event)"
	/>`,
})
class Host {
	readonly entries = signal<PreviewEntry[]>([]);
	readonly counts = signal<PreviewCounts>({ all: 0, selected: 0, warning: 0, invalid: 0 });
	readonly toggleAll = signal<ToggleAllState>({ checked: false, indeterminate: false, disabled: false });
	readonly categories = [
		buildCategory({ id: MERCADO_ID, name: 'Mercado' }),
		buildCategory({ id: SALARIO_ID, name: 'Salário' }),
	];
	readonly selectionLocked = signal(false);
	readonly disabled = signal(false);
	readonly filter = signal<RowFilter>('all');
	readonly selectedChanges: { index: number; checked: boolean }[] = [];
	readonly selectAllChanges: boolean[] = [];
	readonly categoryChanges: { index: number; categoryId: string }[] = [];
}

describe('ImportPreviewTable', () => {
	let fixture: ComponentFixture<Host>;
	let host: Host;
	let element: HTMLElement;
	let loader: HarnessLoader;

	async function render(entries: PreviewEntry[]) {
		TestBed.configureTestingModule({ providers: [provideLocale()] });
		fixture = TestBed.createComponent(Host);
		host = fixture.componentInstance;
		element = fixture.nativeElement;
		loader = TestbedHarnessEnvironment.loader(fixture);
		await setEntries(entries);
	}

	async function setEntries(entries: PreviewEntry[]) {
		host.entries.set(entries);
		host.counts.set(countsOf(entries));
		await fixture.whenStable();
	}

	function rows() {
		return Array.from(element.querySelectorAll<HTMLElement>('tr[mat-row]'));
	}

	function cell(line: number, column: string) {
		const found = rows().find((r) => r.querySelector('.mat-column-line')?.textContent?.trim() === String(line))!;
		return found.querySelector<HTMLElement>(`.mat-column-${column}`)!;
	}

	function rowCheckbox(line: number) {
		return element.querySelector<HTMLInputElement>(`input[aria-label="Importar a linha ${line}"]`)!;
	}

	function categorySelect(line: number) {
		return loader.getHarness(MatSelectHarness.with({ selector: `[aria-label="Categoria da linha ${line}"]` }));
	}

	function masterCheckbox() {
		return element.querySelector<HTMLInputElement>('th input[type="checkbox"]')!;
	}

	describe('rows', () => {
		beforeEach(() => render([entry(0), entry(1, { selected: false }, { line: 9, value: 1500 })]));

		it('should show the headers of the columns', () => {
			const headers = Array.from(element.querySelectorAll('th')).map((th) => th.textContent?.trim());
			expect(headers).toEqual(['', 'Linha', 'Data', 'Descrição', 'Valor', 'Categoria', 'Situação']);
		});

		it('should keep the headers, with the select-all box, in view while the rows scroll (FR-059)', () => {
			const headers = Array.from(element.querySelectorAll('th'));
			expect(headers.every((th) => th.classList.contains('mat-mdc-table-sticky'))).toBe(true);
		});

		it('should show the file line, the date as dd/mm/aaaa, the description and the value', () => {
			expect(cell(4, 'line').textContent?.trim()).toBe('4');
			expect(cell(4, 'date').textContent?.trim()).toBe('05/11/2026');
			expect(cell(4, 'description').textContent?.trim()).toBe('PADARIA SÃO JOÃO');
			expect(cell(4, 'value').textContent).toContain('42,90');
		});

		it('should mark only the positive values, in green (FR-005, FR-006)', async () => {
			await setEntries([entry(0), entry(1, {}, { line: 9, value: 1500 }), entry(2, {}, { line: 10, value: 0 })]);

			expect(cell(4, 'value').textContent).toContain('-R$');
			expect(cell(4, 'value').textContent).toContain('42,90');
			expect(cell(9, 'value').textContent).toContain('1.500,00');
			expect(cell(9, 'value').classList).toContain('positive');
			for (const line of [4, 10]) {
				expect(cell(line, 'value').classList).not.toContain('positive');
			}
			for (const line of [4, 9, 10]) {
				expect(cell(line, 'value').classList).not.toContain('negative');
			}
		});

		it('should show the line, the date and the value in the fixed-width font (FR-010)', () => {
			for (const column of ['line', 'date', 'value']) {
				expect(cell(4, column).classList).toContain('figure');
			}
		});

		it('should show the category of each valid row', async () => {
			expect(await (await categorySelect(4)).getValueText()).toBe('Mercado');
		});
	});

	describe('selecting', () => {
		it('should check the rows that are selected', async () => {
			await render([entry(0), entry(1, { selected: false })]);

			expect(rowCheckbox(4).checked).toBe(true);
			expect(rowCheckbox(5).checked).toBe(false);
		});

		it('should emit the row and its new state when the box is clicked', async () => {
			await render([entry(0), entry(1, { selected: false })]);

			rowCheckbox(5).click();
			rowCheckbox(4).click();

			expect(host.selectedChanges).toEqual([
				{ index: 1, checked: true },
				{ index: 0, checked: false },
			]);
		});

		it('should not let an invalid row be checked', async () => {
			await render([invalidEntry(0, 'Data inválida'), entry(1)]);

			expect(rowCheckbox(4).disabled).toBe(true);
			expect(rowCheckbox(5).disabled).toBe(false);
		});

		it('should lock only the check boxes while the selection is locked', async () => {
			await render([entry(0)]);
			host.selectionLocked.set(true);
			await fixture.whenStable();

			expect(rowCheckbox(4).disabled).toBe(true);
			expect(masterCheckbox().disabled).toBe(true);
			expect(await (await categorySelect(4)).isDisabled()).toBe(false);
		});

		it('should lock everything while disabled', async () => {
			await render([entry(0)]);
			host.disabled.set(true);
			await fixture.whenStable();

			expect(rowCheckbox(4).disabled).toBe(true);
			expect(masterCheckbox().disabled).toBe(true);
			expect(await (await categorySelect(4)).isDisabled()).toBe(true);
		});
	});

	describe('select all', () => {
		beforeEach(() => render([entry(0)]));

		it('should show the state of the box', async () => {
			host.toggleAll.set({ checked: true, indeterminate: false, disabled: false });
			await fixture.whenStable();
			expect(masterCheckbox().checked).toBe(true);

			host.toggleAll.set({ checked: false, indeterminate: true, disabled: false });
			await fixture.whenStable();
			expect(masterCheckbox().getAttribute('aria-checked')).toBe('mixed');
		});

		it('should name the box', () => {
			expect(masterCheckbox().getAttribute('aria-label')).toBe('Marcar todas as linhas válidas sem aviso deste filtro');
		});

		it('should be disabled, with the reason and still able to take the focus, when there is no row for it (FR-014)', async () => {
			host.toggleAll.set({ checked: false, indeterminate: false, disabled: true });
			await fixture.whenStable();

			expect(masterCheckbox().getAttribute('aria-disabled')).toBe('true');
			expect(masterCheckbox().disabled).toBe(false);
			const tooltip = await loader.getHarness(MatTooltipHarness.with({ selector: 'th mat-checkbox' }));
			await tooltip.show();
			expect(await tooltip.getTooltipText()).toBe('Nenhuma linha válida sem aviso neste filtro.');

			masterCheckbox().click();
			expect(host.selectAllChanges).toEqual([]);
			expect(rowCheckbox(4).disabled).toBe(false);
		});

		it('should give the reason to the keyboard and to screen readers too, and only while it is disabled', async () => {
			expect(masterCheckbox().getAttribute('aria-describedby')).toBeFalsy();

			host.toggleAll.set({ checked: false, indeterminate: false, disabled: true });
			await fixture.whenStable();
			const reason = element.querySelector(`#${masterCheckbox().getAttribute('aria-describedby')}`);
			expect(reason?.textContent).toBe('Nenhuma linha válida sem aviso neste filtro.');

			const tooltip = await loader.getHarness(MatTooltipHarness.with({ selector: 'th mat-checkbox' }));
			masterCheckbox().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
			expect(await tooltip.isOpen()).toBe(true);
			masterCheckbox().dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
			expect(await tooltip.isOpen()).toBe(false);
		});

		it('should ask to select all when it is clear, and to clear when it is checked', async () => {
			masterCheckbox().click();
			host.toggleAll.set({ checked: true, indeterminate: false, disabled: false });
			await fixture.whenStable();
			masterCheckbox().click();

			expect(host.selectAllChanges).toEqual([true, false]);
		});
	});

	describe('category', () => {
		it('should offer every category and emit the one chosen for the row', async () => {
			await render([entry(0), entry(1)]);
			const field = await categorySelect(5);

			await field.open();
			expect(await Promise.all((await field.getOptions()).map((option) => option.getText()))).toEqual([
				'Mercado',
				'Salário',
			]);
			await field.clickOptions({ text: 'Salário' });

			expect(host.categoryChanges).toEqual([{ index: 1, categoryId: SALARIO_ID }]);
		});

		it('should leave the select empty while the row has no category', async () => {
			await render([entry(0, { categoryId: null })]);

			expect(await (await categorySelect(4)).getValueText()).toBe('');
		});
	});

	describe('situation', () => {
		it('should show the reason of an invalid row in place of the date, the description and the value, and no category', async () => {
			await render([invalidEntry(0, 'Linha incompleta.'), entry(1)]);

			expect(cell(4, 'reason').textContent?.trim()).toBe('Linha incompleta.');
			expect(cell(4, 'reason').getAttribute('colspan')).toBe('3');
			expect(rows()[0].querySelector('.mat-column-date, .mat-column-description, .mat-column-value')).toBeNull();
			expect(cell(4, 'category').querySelector('mat-select')).toBeNull();
			expect(cell(5, 'category').querySelector('mat-select')).not.toBeNull();
		});

		it('should leave the situation of an invalid row empty', async () => {
			await render([invalidEntry(0, 'Linha incompleta.')]);

			expect(cell(4, 'status').textContent?.trim()).toBe('');
			expect(cell(4, 'status').querySelector('li')).toBeNull();
		});

		it('should keep the line number and the unchecked, disabled box of an invalid row', async () => {
			await render([invalidEntry(0, 'Linha incompleta.')]);

			expect(cell(4, 'line').textContent?.trim()).toBe('4');
			expect(rowCheckbox(4).checked).toBe(false);
			expect(rowCheckbox(4).disabled).toBe(true);
		});

		it('should keep the columns of the header aligned with the cells of an invalid row', async () => {
			await render([invalidEntry(0, 'Linha incompleta.')]);

			const spans = Array.from(rows()[0].querySelectorAll('td')).reduce(
				(total, td) => total + Number(td.getAttribute('colspan') ?? 1),
				0,
			);
			expect(spans).toBe(element.querySelectorAll('th').length);
		});

		it('should show a reason with markup as plain text', async () => {
			await render([invalidEntry(0, '<b>Linha</b> incompleta.')]);

			expect(cell(4, 'reason').textContent?.trim()).toBe('<b>Linha</b> incompleta.');
			expect(cell(4, 'reason').querySelector('b')).toBeNull();
		});

		it('should show a valid row as before next to an invalid one', async () => {
			await render([invalidEntry(0, 'Linha incompleta.'), entry(1)]);

			expect(cell(5, 'date').textContent?.trim()).toBe('05/11/2026');
			expect(cell(5, 'description').textContent?.trim()).toBe('PADARIA SÃO JOÃO');
			expect(cell(5, 'value').textContent).toContain('42,90');
			expect(rows()[1].querySelector('.mat-column-reason')).toBeNull();
		});

		it('should show the reason, and then the cells again, when a row turns invalid and valid with the same index', async () => {
			await render([entry(0)]);

			await setEntries([invalidEntry(0, 'Valor inválido.')]);
			expect(cell(4, 'reason').textContent?.trim()).toBe('Valor inválido.');
			expect(rows()[0].querySelector('.mat-column-date')).toBeNull();

			await setEntries([entry(0)]);
			expect(rows()[0].querySelector('.mat-column-reason')).toBeNull();
			expect(cell(4, 'description').textContent?.trim()).toBe('PADARIA SÃO JOÃO');
		});

		it('should show every warning of a row', async () => {
			await render([entry(0, { warnings: ['Parece uma linha de saldo', 'Possível duplicada de: Padaria'] })]);

			const warnings = Array.from(cell(4, 'status').querySelectorAll('li')).map((item) => item.textContent?.trim());
			expect(warnings).toEqual(['Parece uma linha de saldo', 'Possível duplicada de: Padaria']);
		});

		it('should show nothing for a row without warnings', async () => {
			await render([entry(0)]);

			expect(cell(4, 'status').textContent?.trim()).toBe('');
		});
	});

	describe('filter', () => {
		const entries = [
			entry(0),
			entry(1, { selected: false, warnings: ['Parece uma linha de saldo'] }),
			invalidEntry(2, 'Valor inválido'),
		];

		beforeEach(() => render(entries));

		function group() {
			return loader.getHarness(MatButtonToggleGroupHarness.with({ selector: '[aria-label="Filtrar linhas"]' }));
		}

		it('should offer each filter with its quantity', async () => {
			const toggles = await (await group()).getToggles();

			expect(await Promise.all(toggles.map((toggle) => toggle.getText()))).toEqual([
				'Todas (3)',
				'Selecionadas (1)',
				'Com aviso (1)',
				'Inválidas (1)',
			]);
			expect(await toggles[0].isChecked()).toBe(true);
		});

		it.each([
			['Selecionadas (1)', 'selected'],
			['Com aviso (1)', 'warning'],
			['Inválidas (1)', 'invalid'],
			['Todas (3)', 'all'],
		] as const)('should set the filter to "%s"', async (text, filter) => {
			host.filter.set(filter === 'all' ? 'invalid' : 'all');
			await fixture.whenStable();

			await (await (await group()).getToggles({ text }))[0].check();

			expect(host.filter()).toBe(filter);
		});

		it('should say when no row has the situation', async () => {
			await setEntries([]);

			expect(element.querySelector('tr.mat-mdc-row td')?.textContent?.trim()).toBe('Nenhuma linha nesta situação.');
		});
	});

	describe('selected total', () => {
		it('should say how many of all the rows are selected', async () => {
			await render([entry(0), entry(1, { selected: false }), entry(2)]);

			expect(element.textContent).toContain('2 de 3 linhas selecionadas');
		});

		it('should count all the rows, not only the ones the filter keeps', async () => {
			await render([entry(0), entry(1, { selected: false })]);
			host.counts.set({ all: 5, selected: 1, warning: 0, invalid: 3 });
			await fixture.whenStable();

			expect(element.textContent).toContain('1 de 5 linhas selecionadas');
		});

		it('should use the singular for a single row', async () => {
			await render([entry(0)]);

			expect(element.textContent).toContain('1 de 1 linha selecionada');
			expect(element.textContent).not.toContain('linhas selecionadas');
		});
	});

	describe('numbers in pt-BR', () => {
		it('should group the thousands in the quantities', async () => {
			const entries = Array.from({ length: 2000 }, (_, index) => entry(index, { selected: index > 0 }));
			await render(entries);

			const labels = Array.from(element.querySelectorAll('mat-button-toggle')).map((toggle) => toggle.textContent?.trim());
			expect(labels[0]).toBe('Todas (2.000)');
			expect(labels[1]).toBe('Selecionadas (1.999)');
			expect(element.textContent).toContain('1.999 de 2.000 linhas selecionadas');
		});
	});

	describe('rendering', () => {
		const many = [entry(0), entry(1), entry(2)];

		it('should keep the elements of the rows when a row is selected', async () => {
			await render(many);
			const before = rows();
			const selects = Array.from(element.querySelectorAll('mat-select'));

			host.entries.set(many.map((e) => (e.index === 1 ? { ...e, selected: false } : e)));
			await fixture.whenStable();

			expect(rows()).toHaveLength(3);
			rows().forEach((r, i) => expect(r).toBe(before[i]));
			Array.from(element.querySelectorAll('mat-select')).forEach((s, i) => expect(s).toBe(selects[i]));
			expect(rowCheckbox(5).checked).toBe(false);
		});

		it('should keep the elements of the rows when the category of a row changes', async () => {
			await render(many);
			const before = rows();
			const selects = Array.from(element.querySelectorAll('mat-select'));

			host.entries.set(many.map((e) => (e.index === 1 ? { ...e, categoryId: SALARIO_ID } : e)));
			await fixture.whenStable();

			rows().forEach((r, i) => expect(r).toBe(before[i]));
			Array.from(element.querySelectorAll('mat-select')).forEach((s, i) => expect(s).toBe(selects[i]));
			expect(await (await categorySelect(5)).getValueText()).toBe('Salário');
		});
	});

	describe('scrolling', () => {
		it('should keep the filter, the total and the paginator out of the block of the rows, which is the one that scrolls', async () => {
			await render([entry(0)]);
			const scrolling = element.querySelector('.rows')!;

			expect(scrolling.querySelector('table')).not.toBeNull();
			for (const fixed of ['mat-button-toggle-group', '.selected-total', 'app-list-paginator']) {
				expect(element.querySelector(fixed)).not.toBeNull();
				expect(scrolling.querySelector(fixed)).toBeNull();
			}
		});
	});

	describe('paging', () => {
		const many = (count: number) => Array.from({ length: count }, (_, index) => entry(index));

		it('should render only the 50 rows of the page, even for 2,000 rows', async () => {
			await render(many(2000));

			expect(rows()).toHaveLength(50);
			expect(cell(4, 'line')).toBeTruthy();
		});

		it('should show the next page', async () => {
			await render(many(120));
			const paginator = await loader.getHarness(MatPaginatorHarness);

			expect(await paginator.getRangeLabel()).toBe('1 – 50 de 120');
			await paginator.goToNextPage();

			expect(await paginator.getRangeLabel()).toBe('51 – 100 de 120');
			expect(rows()).toHaveLength(50);
			expect(rows()[0].querySelector('.mat-column-line')?.textContent?.trim()).toBe('54');
		});

		it('should offer the page sizes and show the size chosen', async () => {
			await render(many(120));
			const paginator = await loader.getHarness(MatPaginatorHarness);

			await paginator.setPageSize(100);

			expect(rows()).toHaveLength(100);
		});

		it('should go back to the first page when the filter changes', async () => {
			await render(many(120));
			const paginator = await loader.getHarness(MatPaginatorHarness);
			await paginator.goToNextPage();

			host.filter.set('selected');
			await fixture.whenStable();

			expect(await paginator.getRangeLabel()).toBe('1 – 50 de 120');
			expect(rows()[0].querySelector('.mat-column-line')?.textContent?.trim()).toBe('4');
		});

		it('should go to the last page that still exists when the rows shrink', async () => {
			await render(many(120));
			const paginator = await loader.getHarness(MatPaginatorHarness);
			await paginator.goToNextPage();
			await paginator.goToNextPage();

			await setEntries(many(60));

			expect(await paginator.getRangeLabel()).toBe('51 – 60 de 60');
			expect(rows()).toHaveLength(10);
		});
	});
});
