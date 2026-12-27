import { TransactionInput } from '../../types/transaction';
import { TransactionFilters } from '../../types/transaction-filters';
import { meetsFilters } from './meets-filters';

describe('meetsFilters', () => {
	const transaction: TransactionInput = {
		description: 'Pão de açúcar',
		categoryId: 'mercado',
		accountId: 'corrente',
		value: -12.5,
		date: '2026-09-30',
	};

	it.each<[string, TransactionFilters, boolean]>([
		['no filter', {}, true],
		['empty filters', { description: '', type: '', categoryId: '', accountId: '', month: null }, true],
		['part of the description', { description: 'açú' }, true],
		['the description in another case, without accents', { description: 'PAO DE ACUCAR' }, true],
		['the description with accents it does not have', { description: 'dê' }, true],
		['spaces around the description', { description: '  pão ' }, true],
		['another description', { description: 'padaria' }, false],
		['its type', { type: 'out' }, true],
		['the other type', { type: 'in' }, false],
		['its category', { categoryId: 'mercado' }, true],
		['another category', { categoryId: 'lazer' }, false],
		['its account', { accountId: 'corrente' }, true],
		['another account', { accountId: 'carteira' }, false],
		['its month', { month: new Date(2026, 8, 1) }, true],
		['the month after', { month: new Date(2026, 9, 1) }, false],
		['the same month of another year', { month: new Date(2025, 8, 1) }, false],
		['one filter it meets and one it does not', { type: 'out', categoryId: 'lazer' }, false],
	])('should compare with %s', (_, filters, expected) => {
		expect(meetsFilters(transaction, filters)).toBe(expected);
	});

	it('should read "ª" and "º" as the letters, as the API does', () => {
		expect(meetsFilters({ ...transaction, description: '2ª parcela, nº 7' }, { description: '2a parcela, no' })).toBe(
			true,
		);
		expect(meetsFilters({ ...transaction, description: '2a parcela' }, { description: '2ª' })).toBe(true);
	});
});
