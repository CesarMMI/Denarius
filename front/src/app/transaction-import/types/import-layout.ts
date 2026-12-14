/** The order of the parts of a date (`back/docs/features/006-importacao-de-transacoes/contracts/import-api.yaml`). */
export type DateFormat = 'dayMonthYear' | 'monthDayYear' | 'yearMonthDay';

/** `commaDecimal` is "1.234,56" and `dotDecimal` is "1,234.56". */
export type ValueFormat = 'commaDecimal' | 'dotDecimal';

export type ImportFieldDestination = 'date' | 'description' | 'value';

/** The options of a delimited text file. */
export interface DelimitedTextOptions {
	/** One character (one code point). */
	separator: string;
	/** From 1 to 100. */
	columnCount: number;
}

/** The column (from 1) that holds one part of a transaction. */
export interface ImportLayoutField {
	position: number;
	destination: ImportFieldDestination;
	/** Only on the date field. */
	dateFormat?: DateFormat | null;
	/** Only on the value field. */
	valueFormat?: ValueFormat | null;
}

/** How a file is read: what the API takes to read a file and what a layout keeps. */
export interface ImportReading {
	format: 'delimitedText';
	delimitedText: DelimitedTextOptions;
	/** From 0 to 100. */
	skippedLines: number;
	hasHeader: boolean;
	invertSign: boolean;
	/** In any order when sent; by ascending position when the API answers. */
	fields: ImportLayoutField[];
}

/** What is sent to create or edit a layout. */
export interface ImportLayoutInput {
	name: string;
	defaultCategoryId: string | null;
	defaultAccountId: string | null;
	reading: ImportReading;
}

export interface ImportLayout extends ImportLayoutInput {
	id: string;
	createdAt: string;
	updatedAt: string;
}
