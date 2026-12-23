/** The most transactions one deletion takes. */
export const MAX_DELETE = 2000;

export interface DeleteTransactionBatchInput {
	ids: string[];
}

export interface TransactionBatchDeleteOutput {
	/** How many were deleted by this request; ids that no longer existed don't count. */
	deleted: number;
}
