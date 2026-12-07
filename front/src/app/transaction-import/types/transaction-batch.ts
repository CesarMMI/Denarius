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

/** One item of a duplicates check (`POST transactions/batch/duplicates`). */
export interface TransactionBatchCheckItem {
	accountId: string;
	/** ISO date-time; only the calendar day counts. */
	date: string;
	value: number;
}

export interface TransactionBatchCheckRequest {
	items: TransactionBatchCheckItem[];
}

export interface TransactionBatchResult {
	/** How many transactions were registered. */
	created: number;
}

/** A batch item that matches an already registered transaction. */
export interface TransactionBatchDuplicate {
	/** The position of the item in the batch sent, from 0. */
	index: number;
	/** The registered transaction the item matches. */
	transactionId: string;
	/** The description of that transaction; `null` when it has none. */
	description: string | null;
}

export interface TransactionBatchDuplicates {
	duplicates: TransactionBatchDuplicate[];
}

/** The error body of both endpoints; `errors` is keyed by `items[i]` or by an MVC validation key. */
export interface BatchProblemDetails {
	type?: string;
	title?: string;
	status?: number;
	detail?: string;
	errors?: Record<string, string[]>;
}
