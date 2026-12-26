import { DateFormat, ImportLayoutField, ImportReading, ValueFormat } from '../types/import-layout';

export type SeparatorOption = 'semicolon' | 'comma' | 'tab' | 'pipe' | 'other';

export type ColumnRole = 'date' | 'value' | 'description';

/** The reading as the screen shows it: with "Outro" in the separator and empty fields (`null`) while typing. */
export interface ReadingDraft {
	separator: SeparatorOption;
	/** The character typed in "Outro". */
	otherSeparator: string;
	skippedLines: number | null;
	hasHeader: boolean;
	columnCount: number | null;
	dateColumn: number | null;
	dateFormat: DateFormat;
	valueColumn: number | null;
	valueFormat: ValueFormat;
	descriptionColumn: number | null;
	invertSign: boolean;
}

export type ReadingDraftField =
	'otherSeparator' | 'skippedLines' | 'columnCount' | 'dateColumn' | 'valueColumn' | 'descriptionColumn';

/** The message of each invalid field of a draft; empty when the draft is valid. */
export type ReadingDraftErrors = Partial<Record<ReadingDraftField, string>>;

const SEPARATORS: Record<Exclude<SeparatorOption, 'other'>, string> = {
	semicolon: ';',
	comma: ',',
	tab: '\t',
	pipe: '|',
};

/** The date, the value and the description, each in its own column. */
const MIN_COLUMNS = 3;
const MAX_COLUMNS = 100;
const MAX_SKIPPED_LINES = 100;

const INVALID_SEPARATOR =
	'O separador deve ser um só caractere, diferente de letra, algarismo, espaço, aspas e caracteres de controle.';
const SHARED_COLUMN = 'Esta coluna já é usada por outro campo.';

// Letters, decimal digits, spaces of any kind and the quote; the control characters are checked apart (the tab is allowed).
const NOT_A_SEPARATOR = /[\p{L}\p{Nd}\p{Z}"]/u;
const CONTROL = /\p{Cc}/u;

export function initialReadingDraft(): ReadingDraft {
	return {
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
	};
}

function isInteger(value: number | null, min: number, max: number): value is number {
	return value !== null && Number.isInteger(value) && value >= min && value <= max;
}

/** The separator character the draft stands for; `null` while "Outro" is empty or invalid. */
function separatorOf(draft: Pick<ReadingDraft, 'separator' | 'otherSeparator'>): string | null {
	if (draft.separator !== 'other') return SEPARATORS[draft.separator];
	return separatorError(draft.otherSeparator) ? null : draft.otherSeparator;
}

function separatorError(text: string): string | null {
	if (text === '') return 'Informe o separador.';
	if ([...text].length !== 1) return INVALID_SEPARATOR;
	if (NOT_A_SEPARATOR.test(text) || (CONTROL.test(text) && text !== '\t')) return INVALID_SEPARATOR;
	return null;
}

export function validateReadingDraft(draft: ReadingDraft): ReadingDraftErrors {
	const errors: ReadingDraftErrors = {};

	if (draft.separator === 'other') {
		const message = separatorError(draft.otherSeparator);
		if (message) errors.otherSeparator = message;
	}
	if (!isInteger(draft.skippedLines, 0, MAX_SKIPPED_LINES)) errors.skippedLines = 'Informe de 0 a 100 linhas.';
	const columnCountValid = isInteger(draft.columnCount, MIN_COLUMNS, MAX_COLUMNS);
	if (!columnCountValid) errors.columnCount = 'Informe de 3 a 100 colunas: data, valor e descrição.';

	const maxColumn = columnCountValid ? (draft.columnCount as number) : MAX_COLUMNS;
	const rangeMessage = `A coluna deve ser de 1 a ${maxColumn}.`;

	if (draft.dateColumn === null) errors.dateColumn = 'Informe a coluna da data.';
	else if (!isInteger(draft.dateColumn, 1, maxColumn)) errors.dateColumn = rangeMessage;

	if (draft.valueColumn === null) errors.valueColumn = 'Informe a coluna do valor.';
	else if (!isInteger(draft.valueColumn, 1, maxColumn)) errors.valueColumn = rangeMessage;
	else if (draft.valueColumn === draft.dateColumn) errors.valueColumn = SHARED_COLUMN;

	if (draft.descriptionColumn === null) errors.descriptionColumn = 'Informe a coluna da descrição.';
	else if (!isInteger(draft.descriptionColumn, 1, maxColumn)) errors.descriptionColumn = rangeMessage;
	else if (draft.descriptionColumn === draft.dateColumn || draft.descriptionColumn === draft.valueColumn) {
		errors.descriptionColumn = SHARED_COLUMN;
	}
	return errors;
}

/** The JSON of the API for the draft, with the fields by ascending position; `null` while the draft is invalid. */
export function draftToReading(draft: ReadingDraft): ImportReading | null {
	if (Object.keys(validateReadingDraft(draft)).length > 0) return null;
	const fields: ImportLayoutField[] = [
		{ position: draft.dateColumn as number, destination: 'date', dateFormat: draft.dateFormat },
		{ position: draft.valueColumn as number, destination: 'value', valueFormat: draft.valueFormat },
		{ position: draft.descriptionColumn as number, destination: 'description' },
	];
	fields.sort((a, b) => a.position - b.position);

	return {
		format: 'delimitedText',
		delimitedText: { separator: separatorOf(draft) as string, columnCount: draft.columnCount as number },
		skippedLines: draft.skippedLines as number,
		hasHeader: draft.hasHeader,
		invertSign: draft.invertSign,
		fields,
	};
}

/** Whether a column has the description; the layouts saved before it was required have none. */
export function hasDescription(reading: ImportReading): boolean {
	return reading.fields.some((field) => field.destination === 'description');
}

export function readingToDraft(reading: ImportReading): ReadingDraft {
	const { separator, columnCount } = reading.delimitedText;
	const option = (Object.keys(SEPARATORS) as (keyof typeof SEPARATORS)[]).find((key) => SEPARATORS[key] === separator);
	const date = reading.fields.find((field) => field.destination === 'date');
	const value = reading.fields.find((field) => field.destination === 'value');
	const description = reading.fields.find((field) => field.destination === 'description');
	const initial = initialReadingDraft();

	return {
		separator: option ?? 'other',
		otherSeparator: option ? '' : separator,
		skippedLines: reading.skippedLines,
		hasHeader: reading.hasHeader,
		columnCount,
		dateColumn: date?.position ?? null,
		dateFormat: date?.dateFormat ?? initial.dateFormat,
		valueColumn: value?.position ?? null,
		valueFormat: value?.valueFormat ?? initial.valueFormat,
		descriptionColumn: description?.position ?? null,
		invertSign: reading.invertSign,
	};
}

/**
 * Whether two drafts define the same reading, by their values, even while a field is empty or wrong: a layout without
 * the column of the description is the same as itself.
 */
export function sameReading(a: ReadingDraft, b: ReadingDraft): boolean {
	const [valuesA, valuesB] = [comparable(a), comparable(b)];
	return (Object.keys(valuesA) as (keyof typeof valuesA)[]).every((key) => valuesA[key] === valuesB[key]);
}

/** The values of a draft with the separator as the character it stands for, or the text of "Outro" while it is none. */
function comparable({ separator, otherSeparator, ...values }: ReadingDraft) {
	return { ...values, separator: separatorOf({ separator, otherSeparator }) ?? otherSeparator };
}

const COLUMN_OF: Record<ColumnRole, 'dateColumn' | 'valueColumn' | 'descriptionColumn'> = {
	date: 'dateColumn',
	value: 'valueColumn',
	description: 'descriptionColumn',
};

/** Gives a column to a role; the role that had the column is left without one. */
export function setColumn(draft: ReadingDraft, role: ColumnRole, column: number | null): ReadingDraft {
	const result = { ...draft };
	if (column !== null) {
		for (const other of Object.keys(COLUMN_OF) as ColumnRole[]) {
			if (other !== role && result[COLUMN_OF[other]] === column) result[COLUMN_OF[other]] = null;
		}
	}
	result[COLUMN_OF[role]] = column;
	return result;
}
