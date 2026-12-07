import { ImportRow } from '../../types/import';
import { ImportPreview } from './import-preview';

const CORRENTE_ID = '7c1d2e3f-0000-4000-8000-0000000000c1';
const POUPANCA_ID = '7c1d2e3f-0000-4000-8000-0000000000c2';
const MERCADO_ID = '3f2a1c4e-0000-4000-8000-0000000000a1';
const TRANSPORTE_ID = '3f2a1c4e-0000-4000-8000-0000000000a4';

function buildRow(overrides: Partial<ImportRow> = {}): ImportRow {
	return {
		line: 2,
		raw: { date: '05/11/2026', description: 'PADARIA', value: '-42,90' },
		date: '2026-11-05',
		description: 'PADARIA',
		value: -42.9,
		reason: null,
		isBalance: false,
		...overrides,
	};
}

function invalidRow(line: number, reason = 'Valor inválido'): ImportRow {
	return buildRow({ line, value: null, reason });
}

function balanceRow(line: number): ImportRow {
	return buildRow({ line, description: 'SALDO ANTERIOR', value: 1500, isBalance: true });
}

/** Rows: 0 valid, 1 balance, 2 invalid, 3 valid. */
function mixedPreview() {
	return new ImportPreview([
		buildRow({ line: 2 }),
		balanceRow(3),
		invalidRow(4),
		buildRow({ line: 5, description: null, value: 100 }),
	]);
}

function selectedIndexes(preview: ImportPreview) {
	return preview
		.entries()
		.filter((entry) => entry.selected)
		.map((entry) => entry.index);
}

describe('ImportPreview', () => {
	describe('initial state', () => {
		it('should start valid rows selected, and balance and invalid rows not', () => {
			expect(selectedIndexes(mixedPreview())).toEqual([0, 3]);
		});

		it('should start with no category and no account', () => {
			const preview = mixedPreview();
			expect(preview.entries().map((entry) => entry.categoryId)).toEqual([null, null, null, null]);
			expect(preview.accountId()).toBeNull();
			expect(preview.defaultCategoryId()).toBeNull();
		});

		it('should warn about the balance line only', () => {
			expect(
				mixedPreview()
					.entries()
					.map((entry) => entry.warnings),
			).toEqual([[], ['Parece uma linha de saldo'], [], []]);
		});

		it('should keep the rows in the file order with their file lines', () => {
			expect(
				mixedPreview()
					.entries()
					.map((entry) => entry.row.line),
			).toEqual([2, 3, 4, 5]);
		});

		it('should let a balance line be selected, and never an invalid one', () => {
			const preview = mixedPreview();
			preview.setSelected(1, true);
			preview.setSelected(2, true);
			expect(selectedIndexes(preview)).toEqual([0, 1, 3]);
		});

		it('should let a row be unselected and selected again', () => {
			const preview = mixedPreview();
			preview.setSelected(0, false);
			expect(selectedIndexes(preview)).toEqual([3]);
			preview.setSelected(0, true);
			expect(selectedIndexes(preview)).toEqual([0, 3]);
		});
	});

	describe('categories', () => {
		it('should show the default category on every row without its own', () => {
			const preview = mixedPreview();
			preview.setDefaultCategory(MERCADO_ID);
			expect(preview.entries().map((entry) => entry.categoryId)).toEqual([MERCADO_ID, MERCADO_ID, MERCADO_ID, MERCADO_ID]);
		});

		it('should change the default category only on the rows whose category was not changed', () => {
			const preview = mixedPreview();
			preview.setDefaultCategory(MERCADO_ID);
			preview.setCategory(0, TRANSPORTE_ID);
			preview.setDefaultCategory(POUPANCA_ID);
			expect(preview.entries().map((entry) => entry.categoryId)).toEqual([
				TRANSPORTE_ID,
				POUPANCA_ID,
				POUPANCA_ID,
				POUPANCA_ID,
			]);
		});

		it('should keep a row category equal to the default as its own', () => {
			const preview = mixedPreview();
			preview.setDefaultCategory(MERCADO_ID);
			preview.setCategory(0, MERCADO_ID);
			preview.setDefaultCategory(TRANSPORTE_ID);
			expect(preview.entries()[0].categoryId).toBe(MERCADO_ID);
		});
	});

	describe('counts and filter', () => {
		it('should count all, selected, warning and invalid rows', () => {
			expect(mixedPreview().counts()).toEqual({ all: 4, selected: 2, warning: 1, invalid: 1 });
		});

		it('should follow the selection in the selected count', () => {
			const preview = mixedPreview();
			preview.setSelected(1, true);
			preview.setSelected(0, false);
			expect(preview.counts().selected).toBe(2);
		});

		it.each([
			['all', [0, 1, 2, 3]],
			['selected', [0, 3]],
			['warning', [1]],
			['invalid', [2]],
		] as const)('should list the %s rows', (filter, expected) => {
			const preview = mixedPreview();
			preview.filter.set(filter);
			expect(preview.filteredEntries().map((entry) => entry.index)).toEqual(expected);
		});

		it('should keep the counts of all the rows whatever the filter', () => {
			const preview = mixedPreview();
			preview.filter.set('invalid');
			expect(preview.counts()).toEqual({ all: 4, selected: 2, warning: 1, invalid: 1 });
		});
	});

	describe('select all', () => {
		it('should unselect only the valid rows without warning, and select them again', () => {
			const preview = mixedPreview();
			preview.setSelected(1, true);
			preview.setAllEligible(false);
			expect(selectedIndexes(preview)).toEqual([1]);
			preview.setAllEligible(true);
			expect(selectedIndexes(preview)).toEqual([0, 1, 3]);
		});

		it('should leave out the rows with a duplicate warning', () => {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			preview.applyDuplicates({ duplicates: [{ index: 0, transactionId: 't1', description: 'Padaria' }] });
			preview.setAllEligible(true);
			expect(selectedIndexes(preview)).toEqual([3]);
		});

		it('should report checked, unchecked and in between', () => {
			const preview = mixedPreview();
			expect(preview.toggleAll()).toEqual({ checked: true, indeterminate: false });
			preview.setSelected(0, false);
			expect(preview.toggleAll()).toEqual({ checked: false, indeterminate: true });
			preview.setSelected(3, false);
			expect(preview.toggleAll()).toEqual({ checked: false, indeterminate: false });
		});
	});

	describe('duplicates check', () => {
		it('should check the valid rows, in order, with account, date and value', () => {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			expect(preview.checkItems()).toEqual([
				{ accountId: CORRENTE_ID, date: '2026-11-05T00:00:00.000Z', value: -42.9 },
				{ accountId: CORRENTE_ID, date: '2026-11-05T00:00:00.000Z', value: 1500 },
				{ accountId: CORRENTE_ID, date: '2026-11-05T00:00:00.000Z', value: 100 },
			]);
		});

		it('should send the day written in the file, whatever the time zone', () => {
			const preview = new ImportPreview([buildRow({ date: '2026-01-01' })]);
			preview.setAccount(CORRENTE_ID);
			expect(preview.checkItems()[0].date).toBe('2026-01-01T00:00:00.000Z');
		});

		it('should have nothing to check without an account or without valid rows', () => {
			expect(mixedPreview().checkItems()).toEqual([]);
			const preview = new ImportPreview([invalidRow(2)]);
			preview.setAccount(CORRENTE_ID);
			expect(preview.checkItems()).toEqual([]);
			expect(preview.validCount()).toBe(0);
		});

		it('should count the valid rows', () => {
			expect(mixedPreview().validCount()).toBe(3);
		});

		it('should unselect the rows pointed, mapping the index to the valid rows sent', () => {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			// Sent: rows 0, 1 and 3 of the file; position 2 is the row 3.
			preview.applyDuplicates({ duplicates: [{ index: 2, transactionId: 't1', description: 'Padaria' }] });
			expect(selectedIndexes(preview)).toEqual([0]);
			expect(preview.entries()[3].warnings).toEqual(['Possível duplicada de: Padaria']);
		});

		it('should say when the matching transaction has no description', () => {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			preview.applyDuplicates({ duplicates: [{ index: 0, transactionId: 't1', description: null }] });
			expect(preview.entries()[0].warnings).toEqual(['Possível duplicada de uma transação sem descrição']);
		});

		it('should unselect a pointed row the person selected after the previous check', () => {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			preview.applyDuplicates({ duplicates: [{ index: 0, transactionId: 't1', description: 'Padaria' }] });
			preview.setSelected(0, true);
			preview.applyDuplicates({ duplicates: [{ index: 0, transactionId: 't1', description: 'Padaria' }] });
			expect(selectedIndexes(preview)).toEqual([3]);
		});

		it('should select again the rows the previous check unselected and the new one no longer points', () => {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			preview.applyDuplicates({ duplicates: [{ index: 0, transactionId: 't1', description: 'Padaria' }] });
			expect(selectedIndexes(preview)).toEqual([3]);
			preview.setAccount(POUPANCA_ID);
			preview.applyDuplicates({ duplicates: [] });
			expect(selectedIndexes(preview)).toEqual([0, 3]);
			expect(preview.entries()[0].warnings).toEqual([]);
		});

		it('should not select a balance line again when the check stops pointing it', () => {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			preview.setSelected(1, true);
			preview.applyDuplicates({ duplicates: [{ index: 1, transactionId: 't1', description: null }] });
			expect(selectedIndexes(preview)).toEqual([0, 3]);
			preview.applyDuplicates({ duplicates: [] });
			expect(selectedIndexes(preview)).toEqual([0, 3]);
			expect(preview.entries()[1].warnings).toEqual(['Parece uma linha de saldo']);
		});

		it('should keep the choice of the person on the rows never pointed', () => {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			preview.setSelected(3, false);
			preview.setSelected(1, true);
			preview.applyDuplicates({ duplicates: [] });
			expect(selectedIndexes(preview)).toEqual([0, 1]);
		});

		it('should keep the duplicate warning together with the balance one', () => {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			preview.applyDuplicates({ duplicates: [{ index: 1, transactionId: 't1', description: 'Saldo' }] });
			expect(preview.entries()[1].warnings).toEqual(['Parece uma linha de saldo', 'Possível duplicada de: Saldo']);
		});

		it('should ignore an index outside the rows sent', () => {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			preview.applyDuplicates({ duplicates: [{ index: 9, transactionId: 't1', description: 'x' }] });
			expect(selectedIndexes(preview)).toEqual([0, 3]);
		});
	});

	describe('batch', () => {
		function readyPreview() {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			preview.setDefaultCategory(MERCADO_ID);
			return preview;
		}

		it('should send the selected rows, in the file order, with the category of each row or the default', () => {
			const preview = readyPreview();
			preview.setCategory(3, TRANSPORTE_ID);
			preview.setSelected(1, true);
			expect(preview.batchItems()).toEqual([
				{
					description: 'PADARIA',
					date: '2026-11-05T00:00:00.000Z',
					value: -42.9,
					categoryId: MERCADO_ID,
					accountId: CORRENTE_ID,
				},
				{
					description: 'SALDO ANTERIOR',
					date: '2026-11-05T00:00:00.000Z',
					value: 1500,
					categoryId: MERCADO_ID,
					accountId: CORRENTE_ID,
				},
				{
					description: null,
					date: '2026-11-05T00:00:00.000Z',
					value: 100,
					categoryId: TRANSPORTE_ID,
					accountId: CORRENTE_ID,
				},
			]);
		});

		it('should leave the unselected rows out', () => {
			const preview = readyPreview();
			preview.setSelected(0, false);
			expect(preview.batchItems().map((item) => item.value)).toEqual([100]);
		});

		it('should build no items without an account or a category', () => {
			const withoutAccount = mixedPreview();
			withoutAccount.setDefaultCategory(MERCADO_ID);
			expect(withoutAccount.batchItems()).toEqual([]);
			const withoutCategory = mixedPreview();
			withoutCategory.setAccount(CORRENTE_ID);
			expect(withoutCategory.batchItems()).toEqual([]);
		});

		it('should total the selected rows: count, income and expense', () => {
			const preview = readyPreview();
			expect(preview.summary()).toEqual({ count: 2, income: 100, expense: 42.9 });
		});

		it('should add the totals in cents, without floating point error', () => {
			const preview = new ImportPreview([
				buildRow({ value: 0.1 }),
				buildRow({ value: 0.2 }),
				buildRow({ value: -0.1 }),
				buildRow({ value: -0.2 }),
				buildRow({ value: -1.15 }),
			]);
			expect(preview.summary()).toEqual({ count: 5, income: 0.3, expense: 1.45 });
		});

		it('should total zero without selected rows', () => {
			const preview = readyPreview();
			preview.setAllEligible(false);
			expect(preview.summary()).toEqual({ count: 0, income: 0, expense: 0 });
		});
	});

	describe('API errors per item', () => {
		function readyPreview() {
			const preview = mixedPreview();
			preview.setAccount(CORRENTE_ID);
			preview.setDefaultCategory(MERCADO_ID);
			return preview;
		}

		it('should show the reason on the row of the i-th item sent', () => {
			const preview = readyPreview();
			// Sent: rows 0 and 3 of the file; item 1 is the row 3.
			preview.applyBatchErrors({ 'items[1]': ['Categoria não encontrada.', 'Conta não encontrada.'] });
			expect(preview.entries()[3].warnings).toEqual(['Categoria não encontrada.', 'Conta não encontrada.']);
			expect(preview.entries()[0].warnings).toEqual([]);
			expect(preview.counts().warning).toBe(2);
		});

		it('should keep the rows selected', () => {
			const preview = readyPreview();
			preview.applyBatchErrors({ 'items[0]': ['Categoria não encontrada.'] });
			expect(selectedIndexes(preview)).toEqual([0, 3]);
		});

		it.each(['$.items[1].value', 'items', 'items[]', 'items[1].value', 'items[x]', 'other', 'Items[1]'])(
			'should not turn the key %s into a warning',
			(key) => {
				const preview = readyPreview();
				preview.applyBatchErrors({ [key]: ['Erro.'] });
				expect(preview.counts().warning).toBe(1);
			},
		);

		it('should ignore an item outside the ones sent, and missing errors', () => {
			const preview = readyPreview();
			preview.applyBatchErrors({ 'items[7]': ['Erro.'] });
			preview.applyBatchErrors(undefined);
			expect(preview.counts().warning).toBe(1);
		});

		it('should replace the errors of the previous refusal', () => {
			const preview = readyPreview();
			preview.applyBatchErrors({ 'items[0]': ['Primeiro.'] });
			preview.applyBatchErrors({ 'items[1]': ['Segundo.'] });
			expect(preview.entries()[0].warnings).toEqual([]);
			expect(preview.entries()[3].warnings).toEqual(['Segundo.']);
		});

		it('should clear the errors on the next import', () => {
			const preview = readyPreview();
			preview.applyBatchErrors({ 'items[0]': ['Erro.'] });
			preview.clearBatchErrors();
			expect(preview.counts().warning).toBe(1);
		});

		it('should clear the error of a row when its category changes', () => {
			const preview = readyPreview();
			preview.applyBatchErrors({ 'items[0]': ['Erro.'], 'items[1]': ['Erro.'] });
			preview.setCategory(0, TRANSPORTE_ID);
			expect(preview.entries()[0].warnings).toEqual([]);
			expect(preview.entries()[3].warnings).toEqual(['Erro.']);
		});

		it('should clear the errors of the rows that take the default category when it changes', () => {
			const preview = readyPreview();
			preview.setCategory(0, TRANSPORTE_ID);
			preview.applyBatchErrors({ 'items[0]': ['Erro.'], 'items[1]': ['Erro.'] });
			preview.setDefaultCategory(POUPANCA_ID);
			expect(preview.entries()[0].warnings).toEqual(['Erro.']);
			expect(preview.entries()[3].warnings).toEqual([]);
		});

		it('should clear every error when the account changes', () => {
			const preview = readyPreview();
			preview.applyBatchErrors({ 'items[0]': ['Erro.'], 'items[1]': ['Erro.'] });
			preview.setAccount(POUPANCA_ID);
			expect(preview.counts().warning).toBe(1);
		});

		it('should keep the duplicate warning when an error is cleared', () => {
			const preview = readyPreview();
			preview.applyDuplicates({ duplicates: [{ index: 0, transactionId: 't1', description: 'Padaria' }] });
			preview.setSelected(0, true);
			preview.applyBatchErrors({ 'items[0]': ['Erro.'] });
			expect(preview.entries()[0].warnings).toEqual(['Possível duplicada de: Padaria', 'Erro.']);
			preview.setCategory(0, TRANSPORTE_ID);
			expect(preview.entries()[0].warnings).toEqual(['Possível duplicada de: Padaria']);
		});
	});
});
