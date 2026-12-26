import { ImportLayout, ImportReading } from '../types/import-layout';
import { ImportPreviewLine } from '../types/import-preview-response';

/** The reading of the spec's example: `;`, no header, date in 1, description in 2, value in 3. */
export function buildImportReading(overrides: Partial<ImportReading> = {}): ImportReading {
	return {
		format: 'delimitedText',
		delimitedText: { separator: ';', columnCount: 3 },
		skippedLines: 0,
		hasHeader: false,
		invertSign: false,
		fields: [
			{ position: 1, destination: 'date', dateFormat: 'dayMonthYear' },
			{ position: 2, destination: 'description' },
			{ position: 3, destination: 'value', valueFormat: 'commaDecimal' },
		],
		...overrides,
	};
}

/** The reading of a layout saved before the description was required: no column has it. */
export function buildReadingWithoutDescription(overrides: Partial<ImportReading> = {}): ImportReading {
	return buildImportReading({
		fields: [
			{ position: 1, destination: 'date', dateFormat: 'dayMonthYear' },
			{ position: 3, destination: 'value', valueFormat: 'commaDecimal' },
		],
		...overrides,
	});
}

export function buildImportLayout(overrides: Partial<ImportLayout> = {}): ImportLayout {
	return {
		id: 'nubank',
		name: 'Nubank',
		defaultCategoryId: null,
		defaultAccountId: null,
		reading: buildImportReading(),
		createdAt: '2026-12-01T10:00:00Z',
		updatedAt: '2026-12-01T10:00:00Z',
		...overrides,
	};
}

/** A valid line of the API; pass `error` to get an invalid one (`date`, `description` and `value` then default to `null`). */
export function buildImportPreviewLine(overrides: Partial<ImportPreviewLine> = {}): ImportPreviewLine {
	const invalid = typeof overrides.error === 'string';
	return {
		line: 1,
		date: invalid ? null : '2026-11-05',
		description: invalid ? null : 'PADARIA SÃO JOÃO',
		value: invalid ? null : -42.9,
		error: null,
		looksLikeBalance: false,
		duplicateOf: null,
		...overrides,
	};
}
