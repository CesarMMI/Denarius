import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideLocale } from '../../core/providers/locale.providers';
import { listSelection, ListSelection } from './list-selection';

registerLocaleData(localePt);

/** `count` ids, `r0`, `r1`... */
function rows(count: number, from = 0) {
	return Array.from({ length: count }, (_, i) => `r${from + i}`);
}

describe('listSelection', () => {
	let filter: ReturnType<typeof signal<string>>;
	let selection: ListSelection;

	beforeEach(() => {
		filter = signal('a');
		selection = TestBed.runInInjectionContext(() => listSelection(() => filter()));
	});

	function selected(loaded: readonly string[]) {
		return loaded.filter((id) => selection.isSelected(id));
	}

	describe('rows', () => {
		it('should start with nothing selected', () => {
			expect(selection.isSelected('r0')).toBe(false);
			expect(selection.count(120)).toBe(0);
		});

		it('should select and unselect a row', () => {
			selection.toggle('r1');
			selection.toggle('r2');
			expect(selected(rows(5))).toEqual(['r1', 'r2']);
			expect(selection.count(120)).toBe(2);

			selection.toggle('r1');
			expect(selected(rows(5))).toEqual(['r2']);
			expect(selection.count(120)).toBe(1);
		});
	});

	describe('the header', () => {
		it('should be unchecked and offer the loaded rows when nothing is selected (scenario 8)', () => {
			expect(selection.header(rows(50), 120)).toEqual({
				checked: false,
				indeterminate: false,
				disabled: false,
				label: 'Selecionar as 50 carregadas',
			});
		});

		it('should be partly checked, still offering the loaded rows, with some of them selected (scenario 7)', () => {
			['r0', 'r1', 'r2'].forEach((id) => selection.toggle(id));

			expect(selection.header(rows(50), 120)).toEqual({
				checked: false,
				indeterminate: true,
				disabled: false,
				label: 'Selecionar as 50 carregadas',
			});
		});

		it('should select the loaded rows on the first click, and then offer all of the list (scenario 8)', () => {
			selection.toggleAll(rows(50), 120);

			expect(selected(rows(50))).toHaveLength(50);
			expect(selection.isSelected('r50')).toBe(false);
			expect(selection.count(120)).toBe(50);
			expect(selection.header(rows(50), 120)).toEqual({
				checked: false,
				indeterminate: true,
				disabled: false,
				label: 'Selecionar todas as 120',
			});
		});

		it('should leave the rows that arrive later unselected after the first click (scenario 8)', () => {
			selection.toggleAll(rows(50), 120);

			expect(selection.isSelected('r50')).toBe(false);
			expect(selection.header(rows(100), 120).label).toBe('Selecionar as 100 carregadas');
		});

		it('should select all of the list on the second click, loaded or not (scenario 9)', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);

			expect(selection.count(120)).toBe(120);
			expect(selection.isSelected('r50')).toBe(true);
			expect(selection.isSelected('never-loaded')).toBe(true);
			expect(selection.header(rows(50), 120)).toEqual({
				checked: true,
				indeterminate: false,
				disabled: false,
				label: 'Desmarcar todas',
			});
		});

		it('should keep the rows that arrive later selected once all of the list is (scenario 9)', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);

			expect(selected(rows(50, 50))).toHaveLength(50);
			expect(selection.header(rows(100), 120).checked).toBe(true);
		});

		it('should count the total minus the unselected rows, partly checked (scenario 9)', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);

			selection.toggle('r7');

			expect(selection.isSelected('r7')).toBe(false);
			expect(selection.isSelected('r8')).toBe(true);
			expect(selection.count(120)).toBe(119);
			expect(selection.header(rows(50), 120)).toEqual({
				checked: false,
				indeterminate: true,
				disabled: false,
				label: 'Selecionar as 50 carregadas',
			});
		});

		it('should select a row again after unselecting it in the mode of all', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);
			selection.toggle('r7');

			selection.toggle('r7');

			expect(selection.count(120)).toBe(120);
			expect(selection.header(rows(50), 120).checked).toBe(true);
		});

		it('should unselect everything on the click after all of the list is selected (scenario 10)', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);

			selection.toggleAll(rows(50), 120);

			expect(selection.count(120)).toBe(0);
			expect(selection.isSelected('r50')).toBe(false);
			expect(selection.header(rows(50), 120).label).toBe('Selecionar as 50 carregadas');
		});

		it('should offer all of the list when a list that fits a batch is loaded, and check it on one click (scenario 11)', () => {
			expect(selection.header(rows(30), 30).label).toBe('Selecionar todas as 30');

			selection.toggleAll(rows(30), 30);

			expect(selection.count(30)).toBe(30);
			expect(selection.header(rows(30), 30)).toEqual({
				checked: true,
				indeterminate: false,
				disabled: false,
				label: 'Desmarcar todas',
			});
		});

		it('should offer all of the list when the loaded rows are selected one by one', () => {
			rows(50).forEach((id) => selection.toggle(id));

			expect(selection.header(rows(50), 120).label).toBe('Selecionar todas as 120');
		});

		it('should be checked when every row of a list that fits a batch is selected one by one', () => {
			rows(30).forEach((id) => selection.toggle(id));

			expect(selection.header(rows(30), 30)).toEqual({
				checked: true,
				indeterminate: false,
				disabled: false,
				label: 'Desmarcar todas',
			});
		});

		it('should offer the loaded rows when the exception of the mode of all is one of them', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);
			selection.toggle('r7');

			selection.toggleAll(rows(50), 120);

			expect(selected(rows(50))).toHaveLength(50);
			expect(selection.header(rows(50), 120).label).toBe('Selecionar todas as 120');
		});

		it('should be disabled without rows', () => {
			expect(selection.header([], 0)).toEqual({
				checked: false,
				indeterminate: false,
				disabled: true,
				label: 'Selecionar todas',
			});
		});
	});

	describe('after a reload', () => {
		it('should keep the selected rows that came back and drop the others', () => {
			['r1', 'r2', 'r3'].forEach((id) => selection.toggle(id));

			selection.keep(['r0', 'r1', 'r3', 'r9']);

			expect(selected(rows(10))).toEqual(['r1', 'r3']);
			expect(selection.count(120)).toBe(2);
		});

		/** All of a list of 120 selected, but `r1` and `r2`. */
		function allButTwo() {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);
			selection.toggle('r1');
			selection.toggle('r2');
		}

		it('should keep every unselected row, in the mode of all, when the list was not read whole (FR-032)', () => {
			allButTwo();

			selection.keep(['r0', 'r2', 'r3'], false);

			expect(selection.isSelected('r1')).toBe(false);
			expect(selection.isSelected('r2')).toBe(false);
			expect(selection.count(119)).toBe(117);
		});

		it('should keep the unselected rows that came back, in the mode of all, and forget the others once the list was read whole', () => {
			allButTwo();

			selection.keep(['r0', 'r2', 'r3'], true);

			expect(selection.isSelected('r1')).toBe(true);
			expect(selection.isSelected('r2')).toBe(false);
			// 119 left in the list: the total the answer brings.
			expect(selection.count(119)).toBe(118);
		});

		it('should bring an unselected row back unselected when it is loaded again (SC-009)', () => {
			allButTwo();

			selection.keep(rows(50, 10), false);
			selection.keep(rows(60), false);

			expect(selection.isSelected('r1')).toBe(false);
			expect(selection.count(120, rows(60))).toBe(118);
		});

		it('should keep all of the list selected', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);

			selection.keep(rows(50));

			expect(selection.count(120)).toBe(120);
			expect(selection.isSelected('new-row')).toBe(true);
		});
	});

	describe('forgetting a deleted row', () => {
		it('should take the row out of the selected rows', () => {
			selection.toggle('r1');
			selection.toggle('r2');

			selection.forget('r1');

			expect(selected(rows(5))).toEqual(['r2']);
			expect(selection.count(119)).toBe(1);
		});

		it('should take the row out of the unselected rows, in the mode of all', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);
			selection.toggle('r1');

			selection.forget('r1');

			expect(selection.count(119)).toBe(119);
		});
	});

	describe('clearing', () => {
		it('should unselect the selected rows', () => {
			selection.toggle('r1');

			selection.clear();

			expect(selection.isSelected('r1')).toBe(false);
			expect(selection.count(120)).toBe(0);
		});

		it('should leave the mode of all', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);

			selection.clear();

			expect(selection.isAll()).toBe(false);
			expect(selection.isSelected('r50')).toBe(false);
			expect(selection.count(120)).toBe(0);
		});
	});

	describe('counting the loaded rows', () => {
		it('should never count fewer than the marked rows among the loaded ones, in the mode of all (FR-032)', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);
			selection.toggle('gone-1');
			selection.toggle('gone-2');
			selection.toggle('r0');

			expect(selection.count(3, rows(3))).toBe(2);
			expect(selection.count(120, rows(3))).toBe(117);
		});

		it('should check the header by the same count', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);
			selection.toggle('gone');

			expect(selection.header(rows(3), 3).checked).toBe(true);
		});
	});

	describe('all of the list', () => {
		it('should only be so once it was selected through the header', () => {
			expect(selection.isAll()).toBe(false);
			selection.toggleAll(rows(50), 120);
			expect(selection.isAll()).toBe(false);

			selection.toggleAll(rows(50), 120);
			expect(selection.isAll()).toBe(true);
			selection.toggle('r1');
			expect(selection.isAll()).toBe(true);
		});

		it('should not be so for every row selected one by one', () => {
			rows(30).forEach((id) => selection.toggle(id));

			expect(selection.isAll()).toBe(false);
		});
	});

	describe('its changes', () => {
		it('should change with the selection', () => {
			const before = selection.changes();

			selection.toggle('r1');
			const toggled = selection.changes();
			selection.forget('r1');

			expect(toggled).not.toBe(before);
			expect(selection.changes()).not.toBe(toggled);
		});

		it('should not change on a keep or a forget without effect, selected rows one by one', () => {
			selection.toggle('r1');
			const before = selection.changes();

			selection.keep(rows(5), true);
			selection.forget('r9');

			expect(selection.changes()).toBe(before);
		});

		it('should not change on a keep or a forget without effect, in the mode of all', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);
			selection.toggle('r1');
			const before = selection.changes();

			selection.keep(rows(5), false);
			selection.keep(rows(5), true);
			selection.forget('r9');

			expect(selection.changes()).toBe(before);
		});
	});

	describe('changing the filters or the sort', () => {
		it('should clear the selected rows, in the same update (FR-025)', () => {
			selection.toggleAll(rows(50), 120);
			expect(selection.count(120)).toBe(50);

			filter.set('b');

			expect(selection.count(120)).toBe(0);
			expect(selection.isSelected('r0')).toBe(false);
		});

		it('should clear all of the list', () => {
			selection.toggleAll(rows(50), 120);
			selection.toggleAll(rows(50), 120);

			filter.set('b');

			expect(selection.count(120)).toBe(0);
			expect(selection.isSelected('r60')).toBe(false);
		});

		it('should keep the rows when the filter is set to the same value', () => {
			selection.toggle('r1');

			filter.set('a');

			expect(selection.isSelected('r1')).toBe(true);
		});
	});

	describe('in the locale of the app', () => {
		beforeEach(() => {
			TestBed.resetTestingModule();
			TestBed.configureTestingModule({ providers: [provideLocale()] });
			selection = TestBed.runInInjectionContext(() => listSelection(() => filter()));
		});

		it('should write the numbers of the header as the counter does', () => {
			expect(selection.header(rows(1000), 1200).label).toBe('Selecionar as 1.000 carregadas');

			selection.toggleAll(rows(1000), 1200);
			expect(selection.header(rows(1000), 1200).label).toBe('Selecionar todas as 1.200');
		});
	});
});
