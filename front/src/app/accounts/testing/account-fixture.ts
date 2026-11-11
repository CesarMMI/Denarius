import { Account } from '../types/account';

export function buildAccount(overrides: Partial<Account> = {}): Account {
	return {
		id: '7c1d2e3f-0000-4000-8000-000000000001',
		name: 'Conta corrente',
		color: '#1E88E5',
		balance: 0,
		monthBalance: 0,
		currentBalance: 0,
		canDelete: true,
		createdAt: '2026-01-01T00:00:00.000Z',
		updatedAt: '2026-01-01T00:00:00.000Z',
		...overrides,
	};
}
