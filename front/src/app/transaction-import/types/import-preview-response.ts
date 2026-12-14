/** The registered transaction a line may repeat. */
export interface ImportPreviewDuplicate {
	transactionId: string;
	description: string | null;
}

/** One data line of the file, read by the API. A valid line has `date` and `value` and no `error`; an invalid one has only `line` and `error`. */
export interface ImportPreviewLine {
	/** The line of the file where the record starts, from 1. */
	line: number;
	/** The calendar day, at midnight and with no time zone. */
	date: string | null;
	description: string | null;
	value: number | null;
	/** The first reason the line is invalid, in pt-BR. */
	error: string | null;
	looksLikeBalance: boolean;
	duplicateOf: ImportPreviewDuplicate | null;
}

/** The answer of `POST api/imports/preview`. */
export interface ImportPreviewResponse {
	lines: ImportPreviewLine[];
}
