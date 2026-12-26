export interface Transaction {
	id: string;
	description: string;
	categoryId: string;
	accountId: string;
	value: number;
	/** The day, `YYYY-MM-DD`. */
	date: string;
	createdAt: string;
	updatedAt: string;
}

export type TransactionInput = Pick<Transaction, 'description' | 'categoryId' | 'accountId' | 'value' | 'date'>;
