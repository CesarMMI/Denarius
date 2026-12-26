import { buildImportReading, buildReadingWithoutDescription } from '../testing/import-fixtures';
import { ImportReading } from '../types/import-layout';
import {
	draftToReading,
	hasDescription,
	initialReadingDraft,
	ReadingDraft,
	readingToDraft,
	sameReading,
	setColumn,
	validateReadingDraft,
} from './reading-draft';

function draft(overrides: Partial<ReadingDraft> = {}): ReadingDraft {
	return { ...initialReadingDraft(), ...overrides };
}

describe('reading-draft', () => {
	describe('initialReadingDraft', () => {
		it('should start with the values of the first import', () => {
			expect(initialReadingDraft()).toEqual({
				separator: 'semicolon',
				otherSeparator: '',
				skippedLines: 0,
				hasHeader: false,
				columnCount: 3,
				dateColumn: 1,
				dateFormat: 'dayMonthYear',
				valueColumn: 3,
				valueFormat: 'commaDecimal',
				descriptionColumn: 2,
				invertSign: false,
			});
		});

		it('should be valid', () => {
			expect(validateReadingDraft(initialReadingDraft())).toEqual({});
		});

		it('should give a new object each time', () => {
			expect(initialReadingDraft()).not.toBe(initialReadingDraft());
		});
	});

	describe('validateReadingDraft', () => {
		describe('separator', () => {
			it.each([
				['a slash', '/'],
				['a hyphen', '-'],
				['a dot', '.'],
				['a comma', ','],
				['a tab', '\t'],
				['a symbol outside the BMP', '😀'],
				['a colon', ':'],
			])('should accept %s in "Outro"', (_, char) => {
				expect(validateReadingDraft(draft({ separator: 'other', otherSeparator: char }))).toEqual({});
			});

			it('should ask for the separator when "Outro" is empty', () => {
				expect(validateReadingDraft(draft({ separator: 'other', otherSeparator: '' }))).toEqual({
					otherSeparator: 'Informe o separador.',
				});
			});

			it.each([
				['a letter', 'a'],
				['an accented letter', 'ç'],
				['a digit', '1'],
				['a space', ' '],
				['a non-breaking space', ' '],
				['a quote', '"'],
				['a line feed', '\n'],
				['a null character', '\u0000'],
				['a C1 control character', '\u0085'],
				['two characters', ';;'],
				['two code points outside the BMP', '😀😀'],
			])('should refuse %s in "Outro"', (_, char) => {
				expect(validateReadingDraft(draft({ separator: 'other', otherSeparator: char }))).toEqual({
					otherSeparator:
						'O separador deve ser um só caractere, diferente de letra, algarismo, espaço, aspas e caracteres de controle.',
				});
			});

			it('should not look at "Outro" when another option is chosen', () => {
				expect(validateReadingDraft(draft({ separator: 'pipe', otherSeparator: 'abc' }))).toEqual({});
			});
		});

		describe('skipped lines and column count', () => {
			it.each([0, 1, 100])('should accept %s skipped lines', (skippedLines) => {
				expect(validateReadingDraft(draft({ skippedLines }))).toEqual({});
			});

			it.each([-1, 101, 1.5, null])('should refuse %s skipped lines', (skippedLines) => {
				expect(validateReadingDraft(draft({ skippedLines }))).toEqual({
					skippedLines: 'Informe de 0 a 100 linhas.',
				});
			});

			it.each([3, 100])('should accept %s columns', (columnCount) => {
				expect(validateReadingDraft(draft({ columnCount }))).toEqual({});
			});

			it.each([0, 1, 2, 101, 3.5, null])('should refuse %s columns (FR-067)', (columnCount) => {
				const errors = validateReadingDraft(draft({ columnCount }));
				expect(errors.columnCount).toBe('Informe de 3 a 100 colunas: data, valor e descrição.');
			});
		});

		describe('columns', () => {
			it('should ask for the date column', () => {
				expect(validateReadingDraft(draft({ dateColumn: null }))).toEqual({ dateColumn: 'Informe a coluna da data.' });
			});

			it('should ask for the value column', () => {
				expect(validateReadingDraft(draft({ valueColumn: null }))).toEqual({
					valueColumn: 'Informe a coluna do valor.',
				});
			});

			it('should ask for the description column (FR-061)', () => {
				expect(validateReadingDraft(draft({ descriptionColumn: null }))).toEqual({
					descriptionColumn: 'Informe a coluna da descrição.',
				});
			});

			it.each([0, 4, 1.5])('should refuse the column %s when there are 3 columns', (column) => {
				const message = 'A coluna deve ser de 1 a 3.';
				expect(validateReadingDraft(draft({ dateColumn: column })).dateColumn).toBe(message);
				expect(validateReadingDraft(draft({ valueColumn: column })).valueColumn).toBe(message);
				expect(validateReadingDraft(draft({ descriptionColumn: column })).descriptionColumn).toBe(message);
			});

			it('should accept a column up to the number of columns', () => {
				expect(validateReadingDraft(draft({ columnCount: 5, valueColumn: 5 }))).toEqual({});
			});

			it('should refuse a column past the number of columns when the count is lowered', () => {
				expect(validateReadingDraft(draft({ columnCount: 4, valueColumn: 5 }))).toEqual({
					valueColumn: 'A coluna deve ser de 1 a 4.',
				});
			});

			it('should point only the number of columns when it is lowered below the three that are required', () => {
				expect(validateReadingDraft(draft({ columnCount: 2 }))).toEqual({
					columnCount: 'Informe de 3 a 100 colunas: data, valor e descrição.',
				});
			});

			it('should range the columns by 1 to 100 while the number of columns is empty', () => {
				const errors = validateReadingDraft(draft({ columnCount: null, valueColumn: 101 }));
				expect(errors.valueColumn).toBe('A coluna deve ser de 1 a 100.');
				expect(errors.dateColumn).toBeUndefined();
			});

			it('should refuse a column that two roles share', () => {
				const message = 'Esta coluna já é usada por outro campo.';
				expect(validateReadingDraft(draft({ valueColumn: 1 }))).toEqual({ valueColumn: message });
				expect(validateReadingDraft(draft({ descriptionColumn: 1 }))).toEqual({ descriptionColumn: message });
				expect(validateReadingDraft(draft({ descriptionColumn: 3 }))).toEqual({ descriptionColumn: message });
			});
		});
	});

	describe('draftToReading', () => {
		it('should convert the first import to the JSON of the API', () => {
			expect(draftToReading(initialReadingDraft())).toEqual(buildImportReading());
		});

		it.each([
			['semicolon', undefined, ';'],
			['comma', undefined, ','],
			['tab', undefined, '\t'],
			['pipe', undefined, '|'],
			['other', ':', ':'],
		] as const)('should convert the "%s" separator', (separator, otherSeparator, expected) => {
			const reading = draftToReading(draft({ separator, otherSeparator: otherSeparator ?? '' }));
			expect(reading?.delimitedText.separator).toBe(expected);
		});

		it('should always send the format and the delimited text options', () => {
			const reading = draftToReading(draft({ columnCount: 4 }));
			expect(reading?.format).toBe('delimitedText');
			expect(reading?.delimitedText).toEqual({ separator: ';', columnCount: 4 });
		});

		it('should convert the other options', () => {
			const reading = draftToReading(draft({ skippedLines: 2, hasHeader: true, invertSign: true }));
			expect(reading).toMatchObject({ skippedLines: 2, hasHeader: true, invertSign: true });
		});

		it('should send the fields by ascending position, with the format only where it belongs', () => {
			const reading = draftToReading(
				draft({
					dateColumn: 3,
					valueColumn: 1,
					descriptionColumn: 2,
					dateFormat: 'yearMonthDay',
					valueFormat: 'dotDecimal',
				}),
			);
			expect(reading?.fields).toEqual([
				{ position: 1, destination: 'value', valueFormat: 'dotDecimal' },
				{ position: 2, destination: 'description' },
				{ position: 3, destination: 'date', dateFormat: 'yearMonthDay' },
			]);
		});

		it('should always send the description field (SC-013)', () => {
			expect(draftToReading(draft())?.fields.map((f) => f.destination)).toEqual(['date', 'description', 'value']);
			expect(draftToReading(draft({ descriptionColumn: null }))).toBeNull();
		});

		it('should convert "Outro" with the character of an option to the same reading', () => {
			expect(draftToReading(draft({ separator: 'other', otherSeparator: ';' }))).toEqual(
				draftToReading(draft({ separator: 'semicolon' })),
			);
		});

		it('should give null while the draft is invalid', () => {
			expect(draftToReading(draft({ dateColumn: null }))).toBeNull();
			expect(draftToReading(draft({ separator: 'other', otherSeparator: '' }))).toBeNull();
			expect(draftToReading(draft({ skippedLines: null }))).toBeNull();
		});
	});

	describe('readingToDraft', () => {
		it('should read the fields of the API', () => {
			const reading = buildImportReading({
				delimitedText: { separator: '|', columnCount: 5 },
				skippedLines: 2,
				hasHeader: true,
				invertSign: true,
				fields: [
					{ position: 4, destination: 'description' },
					{ position: 1, destination: 'date', dateFormat: 'monthDayYear' },
					{ position: 5, destination: 'value', valueFormat: 'dotDecimal' },
				],
			});
			expect(readingToDraft(reading)).toEqual({
				separator: 'pipe',
				otherSeparator: '',
				skippedLines: 2,
				hasHeader: true,
				columnCount: 5,
				dateColumn: 1,
				dateFormat: 'monthDayYear',
				valueColumn: 5,
				valueFormat: 'dotDecimal',
				descriptionColumn: 4,
				invertSign: true,
			});
		});

		it('should put a separator that is not an option in "Outro"', () => {
			const draftOfReading = readingToDraft(buildImportReading({ delimitedText: { separator: ':', columnCount: 3 } }));
			expect(draftOfReading).toMatchObject({ separator: 'other', otherSeparator: ':' });
		});

		it('should leave the column of the description empty for a reading without that field (FR-062)', () => {
			expect(readingToDraft(buildReadingWithoutDescription())).toEqual(draft({ descriptionColumn: null }));
		});

		it('should take the null formats of the API on the other fields as no format', () => {
			const reading = buildImportReading({
				fields: [
					{ position: 1, destination: 'date', dateFormat: 'dayMonthYear', valueFormat: null },
					{ position: 2, destination: 'description', dateFormat: null, valueFormat: null },
					{ position: 3, destination: 'value', dateFormat: null, valueFormat: 'commaDecimal' },
				],
			});
			expect(draftToReading(readingToDraft(reading))).toEqual(buildImportReading());
		});
	});

	describe('a reading that goes to the screen and comes back (SC-009)', () => {
		const readings: [string, ImportReading][] = [
			['the first import', buildImportReading()],
			[
				'a tab, header, skipped lines and an inverted sign',
				buildImportReading({
					delimitedText: { separator: '\t', columnCount: 4 },
					skippedLines: 2,
					hasHeader: true,
					invertSign: true,
					fields: [
						{ position: 1, destination: 'date', dateFormat: 'yearMonthDay' },
						{ position: 2, destination: 'description' },
						{ position: 4, destination: 'value', valueFormat: 'dotDecimal' },
					],
				}),
			],
			[
				'a separator in "Outro" and the columns out of order',
				buildImportReading({
					delimitedText: { separator: ':', columnCount: 100 },
					skippedLines: 100,
					fields: [
						{ position: 100, destination: 'value', valueFormat: 'commaDecimal' },
						{ position: 7, destination: 'date', dateFormat: 'monthDayYear' },
						{ position: 50, destination: 'description' },
					].sort((a, b) => a.position - b.position) as ImportReading['fields'],
				}),
			],
			['a separator outside the BMP', buildImportReading({ delimitedText: { separator: '😀', columnCount: 3 } })],
		];

		it.each(readings)('should give the same reading back for %s', (_, reading) => {
			expect(draftToReading(readingToDraft(reading))).toEqual(reading);
		});
	});

	describe('hasDescription', () => {
		it('should tell the reading of a layout saved before the description was required', () => {
			expect(hasDescription(buildImportReading())).toBe(true);
			expect(hasDescription(buildReadingWithoutDescription())).toBe(false);
		});
	});

	describe('sameReading', () => {
		it('should be true for equal drafts', () => {
			expect(sameReading(draft(), draft())).toBe(true);
		});

		it('should be true for "Outro" with the character of an option and that option', () => {
			expect(sameReading(draft({ separator: 'other', otherSeparator: ';' }), draft({ separator: 'semicolon' }))).toBe(
				true,
			);
		});

		it('should ignore the text left in "Outro" when another option is chosen', () => {
			expect(sameReading(draft({ separator: 'tab', otherSeparator: 'x' }), draft({ separator: 'tab' }))).toBe(true);
		});

		it('should be true after undoing a change by hand', () => {
			const changed = setColumn(setColumn(draft(), 'value', 2), 'value', 3);
			expect(sameReading(changed, draft({ descriptionColumn: null }))).toBe(true);
			expect(sameReading(setColumn(changed, 'description', 2), draft())).toBe(true);
		});

		it.each<[string, Partial<ReadingDraft>]>([
			['the separator', { separator: 'comma' }],
			['the skipped lines', { skippedLines: 1 }],
			['the header', { hasHeader: true }],
			['the number of columns', { columnCount: 4 }],
			['the date column', { dateColumn: 2, descriptionColumn: 1 }],
			['the date format', { dateFormat: 'monthDayYear' }],
			['the value format', { valueFormat: 'dotDecimal' }],
			['the description', { descriptionColumn: null }],
			['the sign', { invertSign: true }],
		])('should be false when %s differs', (_, overrides) => {
			expect(sameReading(draft(), draft(overrides))).toBe(false);
		});

		it('should be false when one of them is invalid', () => {
			expect(sameReading(draft(), draft({ dateColumn: null }))).toBe(false);
			expect(sameReading(draft({ dateColumn: null }), draft())).toBe(false);
		});

		describe('between two drafts without the column of the description (FR-062)', () => {
			const old = draft({ descriptionColumn: null });

			it('should be true for the same values', () => {
				expect(sameReading(old, { ...old })).toBe(true);
			});

			it('should be false once another field changes, and true when it is changed back', () => {
				const changed = { ...old, invertSign: true };
				expect(sameReading(old, changed)).toBe(false);
				expect(sameReading(old, { ...changed, invertSign: false })).toBe(true);
			});

			it('should take "Outro" with the character of an option as that option', () => {
				expect(sameReading({ ...old, separator: 'other', otherSeparator: ';' }, old)).toBe(true);
				expect(sameReading({ ...old, separator: 'comma', otherSeparator: 'x' }, { ...old, separator: 'comma' })).toBe(true);
			});
		});

		it('should compare the text of "Outro" as it is while it is no separator', () => {
			const typed = (otherSeparator: string) => draft({ separator: 'other', otherSeparator });
			expect(sameReading(typed('ab'), typed('ab'))).toBe(true);
			expect(sameReading(typed('ab'), typed('cd'))).toBe(false);
			expect(sameReading(typed(''), typed(':'))).toBe(false);
		});
	});

	describe('setColumn', () => {
		it('should give a free column to the role', () => {
			expect(setColumn(draft({ columnCount: 4 }), 'value', 4).valueColumn).toBe(4);
		});

		it('should take the column from the description when the value gets it', () => {
			const result = setColumn(draft(), 'value', 2);
			expect(result.valueColumn).toBe(2);
			expect(result.descriptionColumn).toBeNull();
			expect(validateReadingDraft(result)).toEqual({ descriptionColumn: 'Informe a coluna da descrição.' });
		});

		it('should leave the date without a column when the value gets its column', () => {
			const result = setColumn(draft(), 'value', 1);
			expect(result.valueColumn).toBe(1);
			expect(result.dateColumn).toBeNull();
			expect(validateReadingDraft(result)).toEqual({ dateColumn: 'Informe a coluna da data.' });
		});

		it('should leave the value without a column when the date gets its column', () => {
			const result = setColumn(draft(), 'date', 3);
			expect(result.dateColumn).toBe(3);
			expect(result.valueColumn).toBeNull();
			expect(validateReadingDraft(result)).toEqual({ valueColumn: 'Informe a coluna do valor.' });
		});

		it('should take the column from the value when the description gets it', () => {
			const result = setColumn(draft(), 'description', 3);
			expect(result.descriptionColumn).toBe(3);
			expect(result.valueColumn).toBeNull();
		});

		it('should empty the description without touching the others', () => {
			expect(setColumn(draft(), 'description', null)).toEqual(draft({ descriptionColumn: null }));
		});

		it('should empty a role without touching the others', () => {
			expect(setColumn(draft(), 'date', null)).toEqual(draft({ dateColumn: null }));
		});

		it('should keep a role that already has the column', () => {
			expect(setColumn(draft(), 'date', 1)).toEqual(draft());
		});

		it('should not change the draft it received', () => {
			const original = draft();
			setColumn(original, 'value', 2);
			expect(original).toEqual(draft());
		});

		it('should not mistake an empty role for the empty role being assigned', () => {
			const result = setColumn(draft({ descriptionColumn: null, dateColumn: null }), 'value', null);
			expect(result.valueColumn).toBeNull();
			expect(result.dateColumn).toBeNull();
		});
	});
});
