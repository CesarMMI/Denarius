import { DateUtils } from '../../../shared/date/utils/date-utils';
import { TransactionInput } from '../../types/transaction';
import { TransactionFilters } from '../../types/transaction-filters';

/**
 * Whether the list with these filters has the transaction, by the rules of the API: the description is looked for
 * anywhere in the text, whatever the case and the accents. The list itself can't tell, because it comes in batches.
 */
export function meetsFilters(transaction: TransactionInput, filters: TransactionFilters): boolean {
	const { description, type, categoryId, accountId, month } = filters;
	return (
		searchText(transaction.description).includes(searchText(description ?? '')) &&
		(!type || type === (transaction.value > 0 ? 'in' : 'out')) &&
		(!categoryId || categoryId === transaction.categoryId) &&
		(!accountId || accountId === transaction.accountId) &&
		(!month || DateUtils.toMonthKey(month) === transaction.date.slice(0, 7))
	);
}

function searchText(text: string) {
	return text.trim().normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}
