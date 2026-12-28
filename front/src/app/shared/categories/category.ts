/** What the API answers when a category is created or edited. */
export interface SavedCategory {
	id: string;
	name: string;
	color: string;
	createdAt: string;
	updatedAt: string;
}

/** A category of the list, with what the API works out from its transactions. */
export interface Category extends SavedCategory {
	transactionCount: number;
	balance: number;
	canDelete: boolean;
}

export type CategoryInput = Pick<Category, 'name' | 'color'>;
