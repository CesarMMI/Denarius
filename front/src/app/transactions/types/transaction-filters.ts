/** A filter left out or empty is not applied. */
export interface TransactionFilters {
	description?: string;
	type?: 'in' | 'out' | '';
	categoryId?: string;
	accountId?: string;
	/** The first day of the month. */
	month?: Date | null;
}
