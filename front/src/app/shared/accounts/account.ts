export interface Account {
	id: string;
	name: string;
	color: string;
	/** Every transaction up to the end of the month, future ones included. */
	balance: number;
	/** Only the transactions of the month. */
	monthBalance: number;
	/** Every transaction up to today, whatever the month. */
	currentBalance: number;
	canDelete: boolean;
	createdAt: string;
	updatedAt: string;
}

export type AccountInput = Pick<Account, 'name' | 'color'>;
