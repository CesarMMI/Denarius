/** One transaction of a batch to register (`POST transactions/batch`): the same fields as `TransactionInput`. */
export interface TransactionBatchItem {
	description: string | null;
	/** ISO date-time; only the calendar day counts. */
	date: string;
	/** Positive is an income; negative is an expense. */
	value: number;
	categoryId: string;
	accountId: string;
}

export interface TransactionBatchRequest {
	items: TransactionBatchItem[];
}

export interface TransactionBatchResult {
	/** How many transactions were registered. */
	created: number;
}

/** The error body of the batch and of the read of a file; `errors` is keyed by `items[i]` or by an MVC validation key. */
export interface BatchProblemDetails {
	type?: string;
	title?: string;
	status?: number;
	detail?: string;
	errors?: Record<string, string[]>;
}
