import { Routes } from '@angular/router';

export const routes: Routes = [
	{
		path: '',
		pathMatch: 'full',
		redirectTo: 'transactions',
	},
	{
		path: 'import',
		loadChildren: () => import('./transaction-import/transaction-import.routes').then((m) => m.transactionImportRoutes),
	},
	// The import's old address, which may be saved, before `transactions` takes it. Relative, so the rest of the path
	// (`/layouts`) and the query (the page of the list) carry over: an absolute redirect drops the query.
	{
		path: 'transactions/import',
		redirectTo: 'import',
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
	// An address that does not exist opens the same page as the root.
	{
		path: '**',
		redirectTo: 'transactions',
	},
];
