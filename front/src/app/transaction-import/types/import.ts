/** One data line of the file as the preview shows it: what the API read, ready to show and to send. */
export interface ImportRow {
	/** The file line where the record starts. */
	line: number;
	/** `YYYY-MM-DD`, the day the API read; `null` when the line is invalid. */
	date: string | null;
	/** Cleaned; `null` when the line is invalid. */
	description: string | null;
	/** Negative is an expense; `null` when the line is invalid. */
	value: number | null;
	/** The reason the line is invalid, in pt-BR; `null` when valid. */
	reason: string | null;
	/** A valid row that looks like a balance line. */
	isBalance: boolean;
	/** The registered transaction the row may repeat, as the API read it with an account; absent when none (or not read yet). */
	duplicateOf?: { description: string };
}

export type RowFilter = 'all' | 'selected' | 'warning' | 'invalid';
