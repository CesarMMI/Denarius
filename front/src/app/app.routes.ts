import { Routes } from '@angular/router';

export const routes: Routes = [
	{
		path: '',
		pathMatch: 'full',
		redirectTo: 'transactions',
	},
	// Before `transactions`, which would otherwise take the path as its own.
	{
		path: 'transactions/import',
		loadChildren: () => import('./transaction-import/transaction-import.routes').then((m) => m.transactionImportRoutes),
	},
	{
		path: 'transactions',
		loadChildren: () => import('./transactions/transactions.routes').then((m) => m.transactionsRoutes),
	},
	{
		path: 'categories',
		loadChildren: () => import('./categories/categories.routes').then((m) => m.categoriesRoutes),
	},
	{
		path: 'accounts',
		loadChildren: () => import('./accounts/accounts.routes').then((m) => m.accountsRoutes),
	},
	{
		path: 'reports',
		loadChildren: () => import('./reports/reports.routes').then((m) => m.reportsRoutes),
	},
];
