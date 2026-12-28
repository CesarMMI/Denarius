import { toImportRow } from '../../reading/preview-rows';
import { buildImportPreviewLine } from '../../testing/import-fixtures';
import { ImportPreviewLine } from '../../types/import-preview-response';
import { ImportPreview } from './import-preview';

const CORRENTE_ID = '7c1d2e3f-0000-4000-8000-0000000000c1';
const POUPANCA_ID = '7c1d2e3f-0000-4000-8000-0000000000c2';
const MERCADO_ID = '3f2a1c4e-0000-4000-8000-0000000000a1';
const TRANSPORTE_ID = '3f2a1c4e-0000-4000-8000-0000000000a4';

/** A valid line of the API: the 5th of November, "PADARIA", -42,90. */
function validLine(overrides: Partial<ImportPreviewLine> = {}): ImportPreviewLine {
	return buildImportPreviewLine({ line: 2, description: 'PADARIA', ...overrides });
}

function invalidLine(line: number, reason = 'Valor inválido.'): ImportPreviewLine {
	return buildImportPreviewLine({ line, error: reason });
}

function balanceLine(line: number): ImportPreviewLine {
	return validLine({ line, description: 'SALDO ANTERIOR', value: 1500, looksLikeBalance: true });
}

/** Lines: 0 valid, 1 balance, 2 invalid, 3 valid. */
function mixedLines(overrides: Record<number, Partial<ImportPreviewLine>> = {}): ImportPreviewLine[] {
	return [
		validLine({ line: 2, ...overrides[0] }),
		{ ...balanceLine(3), ...overrides[1] },
		{ ...invalidLine(4), ...overrides[2] },
		validLine({ line: 5, description: 'PIX', value: 100, ...overrides[3] }),
	];
}

function previewOf(lines: ImportPreviewLine[]) {
	return new ImportPreview(lines.map(toImportRow));
}

function mixedPreview(overrides: Record<number, Partial<ImportPreviewLine>> = {}) {
	return previewOf(mixedLines(overrides));
}

function selectedIndexes(preview: ImportPreview) {
	return preview
		.entries()
		.filter((entry) => entry.selected)
		.map((entry) => entry.index);
}

const PADARIA = { transactionId: 't1', description: 'Padaria' };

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

		it('should count the valid rows', () => {
			expect(mixedPreview().validCount()).toBe(3);
			expect(previewOf([invalidLine(2)]).validCount()).toBe(0);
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

	describe('adjustments of the person', () => {
		it('should start with none', () => {
			expect(mixedPreview().adjusted()).toBe(false);
		});

		it.each<[string, (preview: ImportPreview) => void]>([
			['a row is unmarked', (preview) => preview.setSelected(0, false)],
			['a row is marked', (preview) => preview.setSelected(1, true)],
			['every row is unmarked', (preview) => preview.setAllEligible(false)],
			['the category of a row changes', (preview) => preview.setCategory(0, MERCADO_ID)],
		])('should have one once %s', (_, adjust) => {
			const preview = mixedPreview();
			adjust(preview);
			expect(preview.adjusted()).toBe(true);
		});

		it('should not count the attempt to mark an invalid row', () => {
			const preview = mixedPreview();
			preview.setSelected(2, true);
			expect(preview.adjusted()).toBe(false);
		});

		it('should not count the default category, the account or the possible duplicates of the account', () => {
			const preview = mixedPreview();
			preview.setDefaultCategory(MERCADO_ID);
			preview.setAccount(CORRENTE_ID);
			preview.applyAccountRead(mixedLines({ 0: { duplicateOf: PADARIA } }));
			expect(preview.adjusted()).toBe(false);
		});

		it('should keep them through the read with the account', () => {
			const preview = mixedPreview();
			preview.setCategory(0, MERCADO_ID);
			preview.applyAccountRead(mixedLines());
			expect(preview.adjusted()).toBe(true);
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
			const preview = mixedPreview({ 0: { duplicateOf: PADARIA } });
			preview.setAllEligible(true);
			expect(selectedIndexes(preview)).toEqual([3]);
		});

		it('should report checked, unchecked and in between', () => {
			const preview = mixedPreview();
			expect(preview.toggleAll()).toEqual({ checked: true, indeterminate: false, disabled: false });
			preview.setSelected(0, false);
			expect(preview.toggleAll()).toEqual({ checked: false, indeterminate: true, disabled: false });
			preview.setSelected(3, false);
			expect(preview.toggleAll()).toEqual({ checked: false, indeterminate: false, disabled: false });
		});
	});

	describe('select all, with a filter (FR-014)', () => {
		it('should change only the rows the filter shows', () => {
			const preview = mixedPreview();
			preview.setSelected(0, false);
			preview.filter.set('selected');
			expect(preview.toggleAll()).toEqual({ checked: true, indeterminate: false, disabled: false });

			preview.setAllEligible(false);

			expect(selectedIndexes(preview)).toEqual([]);
			expect(preview.toggleAll()).toEqual({ checked: false, indeterminate: false, disabled: true });
		});

		it('should leave marked a row with a warning that the person marked', () => {
			const preview = mixedPreview();
			preview.setSelected(1, true);
			preview.filter.set('selected');
			preview.setAllEligible(false);
			expect(selectedIndexes(preview)).toEqual([1]);
			expect(preview.toggleAll().disabled).toBe(true);
		});

		it.each(['warning', 'invalid'] as const)('should have nothing to change in "%s"', (filter) => {
			const preview = mixedPreview();
			preview.filter.set(filter);
			expect(preview.toggleAll()).toEqual({ checked: false, indeterminate: false, disabled: true });

			preview.setAllEligible(true);
			preview.setAllEligible(false);

			expect(selectedIndexes(preview)).toEqual([0, 3]);
			expect(preview.adjusted()).toBe(false);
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
					date: '2026-11-05',
					value: -42.9,
					categoryId: MERCADO_ID,
					accountId: CORRENTE_ID,
				},
				{
					description: 'SALDO ANTERIOR',
					date: '2026-11-05',
					value: 1500,
					categoryId: MERCADO_ID,
					accountId: CORRENTE_ID,
				},
				{
					description: 'PIX',
					date: '2026-11-05',
					value: 100,
					categoryId: TRANSPORTE_ID,
					accountId: CORRENTE_ID,
				},
			]);
		});

		it('should not count nor send a row without a description, even with no reason from the API', () => {
			const preview = mixedPreview({ 3: { description: null } });
			preview.setAccount(CORRENTE_ID);
			preview.setDefaultCategory(MERCADO_ID);
			expect(selectedIndexes(preview)).toEqual([0]);
			expect(preview.validCount()).toBe(2);
			expect(preview.batchItems().map((item) => item.description)).toEqual(['PADARIA']);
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
			const preview = previewOf([
				validLine({ line: 1, value: 0.1 }),
				validLine({ line: 2, value: 0.2 }),
				validLine({ line: 3, value: -0.1 }),
				validLine({ line: 4, value: -0.2 }),
				validLine({ line: 5, value: -1.15 }),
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
			const preview = mixedPreview({ 0: { duplicateOf: PADARIA } });
			preview.setAccount(CORRENTE_ID);
			preview.setDefaultCategory(MERCADO_ID);
			preview.setSelected(0, true);
			preview.applyBatchErrors({ 'items[0]': ['Erro.'] });
			expect(preview.entries()[0].warnings).toEqual(['Possível duplicada de: Padaria', 'Erro.']);
			preview.setCategory(0, TRANSPORTE_ID);
			expect(preview.entries()[0].warnings).toEqual(['Possível duplicada de: Padaria']);
		});
	});

	describe('created from the lines of the API', () => {
		const padaria = { transactionId: 't1', description: 'Padaria' };

		/** Lines 1 valid, 2 balance, 3 invalid, 4 and 5 valid with a possible duplicate. */
		function apiLines(): ImportPreviewLine[] {
			return [
				buildImportPreviewLine({ line: 1 }),
				buildImportPreviewLine({ line: 2, looksLikeBalance: true }),
				buildImportPreviewLine({ line: 3, error: 'Linha incompleta.' }),
				buildImportPreviewLine({ line: 4, duplicateOf: padaria }),
				buildImportPreviewLine({ line: 5, duplicateOf: { transactionId: 't2', description: 'Mercado' } }),
			];
		}

		function apiPreview() {
			return new ImportPreview(apiLines().map(toImportRow));
		}

		it('should start the invalid, balance and possible duplicate rows unselected', () => {
			expect(selectedIndexes(apiPreview())).toEqual([0]);
		});

		it('should warn about the balance and the duplicates, with their descriptions (FR-065)', () => {
			expect(
				apiPreview()
					.entries()
					.map((entry) => entry.warnings),
			).toEqual([
				[],
				['Parece uma linha de saldo'],
				[],
				['Possível duplicada de: Padaria'],
				['Possível duplicada de: Mercado'],
			]);
		});

		it('should show the reason of the invalid row and no warning on it', () => {
			const entry = apiPreview().entries()[2];
			expect(entry.row.reason).toBe('Linha incompleta.');
			expect(entry.warnings).toEqual([]);
			expect(entry.selected).toBe(false);
		});

		it('should count the duplicate rows as warnings', () => {
			expect(apiPreview().counts()).toEqual({ all: 5, selected: 1, warning: 3, invalid: 1 });
		});

		it('should leave the rows with a warning out of the select all', () => {
			const preview = apiPreview();
			preview.setAllEligible(true);
			expect(selectedIndexes(preview)).toEqual([0]);
		});

		it.each(['America/Sao_Paulo', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Tokyo', 'UTC'])(
			'should send only the day of the API in the time zone %s (FR-066)',
			(zone) => {
				vi.stubEnv('TZ', zone);
				try {
					expect(new Date(2026, 10, 5).getTimezoneOffset() === 0).toBe(zone === 'UTC');
					const preview = apiPreview();
					preview.setAccount(CORRENTE_ID);
					preview.setDefaultCategory(MERCADO_ID);
					expect(preview.batchItems()[0].date).toBe('2026-11-05');
				} finally {
					vi.unstubAllEnvs();
				}
			},
		);
	});

	describe('read with the account', () => {
		const padaria = { transactionId: 't1', description: 'Padaria' };

		/** Lines 1 valid, 2 balance, 3 invalid, 4 valid. */
		function plainLines(overrides: Record<number, Partial<ImportPreviewLine>> = {}): ImportPreviewLine[] {
			return [
				buildImportPreviewLine({ line: 1, ...overrides[1] }),
				buildImportPreviewLine({ line: 2, looksLikeBalance: true, ...overrides[2] }),
				buildImportPreviewLine({ line: 3, error: 'Linha incompleta.', ...overrides[3] }),
				buildImportPreviewLine({ line: 4, description: 'PIX', value: 100, ...overrides[4] }),
			];
		}

		function apiPreview() {
			const preview = new ImportPreview(plainLines().map(toImportRow));
			preview.setAccount(CORRENTE_ID);
			return preview;
		}

		it('should say the lines are the same', () => {
			expect(apiPreview().applyAccountRead(plainLines())).toBe(true);
		});

		it('should unselect and warn the lines pointed, matching them by the line number', () => {
			const preview = apiPreview();
			// The line numbers are 1, 2, 3 and 4 and the positions among the valid rows are 0, 1 and 2: line 4 is position 2.
			preview.applyAccountRead(plainLines({ 4: { duplicateOf: padaria } }));
			expect(selectedIndexes(preview)).toEqual([0]);
			expect(preview.entries()[3].warnings).toEqual(['Possível duplicada de: Padaria']);
			expect(preview.entries()[0].warnings).toEqual([]);
		});

		it('should name each duplicate by the description of its transaction (FR-065)', () => {
			const preview = apiPreview();
			const mercado = { transactionId: 't2', description: 'Mercado' };
			preview.applyAccountRead(plainLines({ 1: { duplicateOf: mercado }, 4: { duplicateOf: padaria } }));
			expect(preview.entries()[0].warnings).toEqual(['Possível duplicada de: Mercado']);
			expect(preview.entries()[3].warnings).toEqual(['Possível duplicada de: Padaria']);
		});

		it('should keep the selection and the categories of the rows', () => {
			const preview = apiPreview();
			preview.setDefaultCategory(MERCADO_ID);
			preview.setSelected(0, false);
			preview.setSelected(1, true);
			preview.setCategory(3, TRANSPORTE_ID);
			preview.applyAccountRead(plainLines());
			expect(selectedIndexes(preview)).toEqual([1, 3]);
			expect(preview.entries().map((entry) => entry.categoryId)).toEqual([
				MERCADO_ID,
				MERCADO_ID,
				MERCADO_ID,
				TRANSPORTE_ID,
			]);
		});

		it('should unselect a pointed row the person selected after the previous read', () => {
			const preview = apiPreview();
			preview.applyAccountRead(plainLines({ 1: { duplicateOf: padaria } }));
			preview.setSelected(0, true);
			preview.applyAccountRead(plainLines({ 1: { duplicateOf: padaria } }));
			expect(selectedIndexes(preview)).toEqual([3]);
		});

		it('should select again the rows the previous read unselected and the new one no longer points', () => {
			const preview = apiPreview();
			preview.applyAccountRead(plainLines({ 1: { duplicateOf: padaria } }));
			expect(selectedIndexes(preview)).toEqual([3]);
			preview.setAccount(POUPANCA_ID);
			preview.applyAccountRead(plainLines());
			expect(selectedIndexes(preview)).toEqual([0, 3]);
			expect(preview.entries()[0].warnings).toEqual([]);
		});

		it('should select again a row pointed when the preview was created', () => {
			const preview = new ImportPreview(plainLines({ 1: { duplicateOf: padaria } }).map(toImportRow));
			expect(selectedIndexes(preview)).toEqual([3]);
			preview.applyAccountRead(plainLines());
			expect(selectedIndexes(preview)).toEqual([0, 3]);
		});

		it('should not select a balance line again when the read stops pointing it', () => {
			const preview = apiPreview();
			preview.setSelected(1, true);
			preview.applyAccountRead(plainLines({ 2: { duplicateOf: padaria } }));
			expect(selectedIndexes(preview)).toEqual([0, 3]);
			preview.applyAccountRead(plainLines());
			expect(selectedIndexes(preview)).toEqual([0, 3]);
			expect(preview.entries()[1].warnings).toEqual(['Parece uma linha de saldo']);
		});

		it('should keep the choice of the person on the rows never pointed', () => {
			const preview = apiPreview();
			preview.setSelected(3, false);
			preview.setSelected(1, true);
			preview.applyAccountRead(plainLines());
			expect(selectedIndexes(preview)).toEqual([0, 1]);
		});

		it('should keep the duplicate warning together with the balance one', () => {
			const preview = apiPreview();
			preview.applyAccountRead(plainLines({ 2: { duplicateOf: { transactionId: 't1', description: 'Saldo' } } }));
			expect(preview.entries()[1].warnings).toEqual(['Parece uma linha de saldo', 'Possível duplicada de: Saldo']);
		});

		it('should ignore the duplicate of an invalid line', () => {
			const preview = apiPreview();
			preview.applyAccountRead(plainLines({ 3: { duplicateOf: padaria } }));
			expect(preview.entries()[2].warnings).toEqual([]);
			expect(preview.counts().warning).toBe(1);
		});

		it('should match nothing and say so when the lines are not the same', () => {
			const preview = apiPreview();
			preview.setSelected(0, false);
			const changed: ImportPreviewLine[][] = [
				plainLines().slice(0, 3),
				[...plainLines(), buildImportPreviewLine({ line: 5 })],
				plainLines({ 4: { line: 6, duplicateOf: padaria } }),
				plainLines({ 1: { value: -43 } }),
				plainLines({ 1: { date: '2026-11-06' } }),
				plainLines({ 1: { description: 'OUTRA' } }),
				plainLines({ 4: { error: 'Valor inválido.', value: null, date: null } }),
			];
			for (const lines of changed) {
				expect(preview.applyAccountRead(lines)).toBe(false);
			}
			expect(selectedIndexes(preview)).toEqual([3]);
			expect(preview.counts().warning).toBe(1);
		});

		it('should match the lines by their numbers, not by their position', () => {
			const rows = [
				buildImportPreviewLine({ line: 4 }),
				buildImportPreviewLine({ line: 9, error: 'Linha incompleta.' }),
				buildImportPreviewLine({ line: 12 }),
			];
			const preview = new ImportPreview(rows.map(toImportRow));
			preview.applyAccountRead([rows[0], rows[1], { ...rows[2], duplicateOf: padaria }]);
			expect(preview.entries()[2].warnings).toEqual(['Possível duplicada de: Padaria']);
			expect(selectedIndexes(preview)).toEqual([0]);
		});
	});
});
