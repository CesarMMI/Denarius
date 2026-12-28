/** What the API answers when an account is created or edited. */
export interface SavedAccount {
	id: string;
	name: string;
	color: string;
	createdAt: string;
	updatedAt: string;
}

/** An account of the list, with what the API works out for the month asked for. */
export interface Account extends SavedAccount {
	/** Every transaction up to the end of the month, future ones included. */
	balance: number;
	/** Only the transactions of the month. */
	monthBalance: number;
	/** Every transaction up to today, whatever the month. */
	currentBalance: number;
	canDelete: boolean;
}

export type AccountInput = Pick<Account, 'name' | 'color'>;
