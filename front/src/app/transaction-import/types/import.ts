/** One non-blank record of the CSV: its fields and the file line (1-based) where it starts. */
export interface CsvRecord {
	line: number;
	fields: string[];
}

/** The file read: every non-blank record, and where the header can be. */
export interface ImportFile {
	/** One character, valid for the whole file. */
	separator: string;
	/** Every non-blank record, in file order, including the lines before the header and the header itself. */
	records: CsvRecord[];
	/** Indexes in `records` of the lines the person can pick as the header (2+ columns, among the first 20). */
	headerCandidates: number[];
	/** Index in `records` of the header the page starts with. */
	suggestedHeader: number;
}

/** The outcome of reading a file: the file, or the reason it was refused (already in pt-BR). */
export type ImportReadResult = { ok: true; file: ImportFile } | { ok: false; message: string };

/** `br` is "1.234,56" and `us` is "1,234.56". */
export type ValueFormat = 'br' | 'us';

/** What the person chose: the header line and the column of each role (indexes in the header, `null` when unset). */
export interface ImportMapping {
	/** Index in `ImportFile.records`. */
	headerIndex: number;
	dateColumn: number | null;
	descriptionColumn: number | null;
	valueColumn: number | null;
	valueFormat: ValueFormat;
}

/** One data line, read with a mapping. */
export interface ImportRow {
	/** The file line where the record starts. */
	line: number;
	/** The texts of the mapped columns, as in the file (`''` when the column is unset or the line is short). */
	raw: { date: string; description: string; value: string };
	/** `YYYY-MM-DD`, as written in the file; `null` when it is not a valid date. */
	date: string | null;
	/** Cleaned; `null` when empty. */
	description: string | null;
	/** Negative is an expense; `null` when it is not a valid value. */
	value: number | null;
	/** The first reason the row is invalid, in pt-BR; `null` when valid. */
	reason: string | null;
	/** A valid row that looks like a balance line. */
	isBalance: boolean;
}

export type RowFilter = 'all' | 'selected' | 'warning' | 'invalid';
