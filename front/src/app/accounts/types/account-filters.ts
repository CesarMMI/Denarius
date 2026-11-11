/** A filter left out or empty is not applied. */
export interface AccountFilters {
	name?: string;
	/** Keeps the accounts with (`true`) or without (`false`) transactions, of any date. */
	withTransaction?: boolean | '';
	/** Keeps the accounts by the sign of their balance at the end of the month. */
	balanceSign?: 'positive' | 'negative' | 'zero' | '';
	/** The first day of the month the balances refer to; the API's current month when left out. */
	month?: Date | null;
}
