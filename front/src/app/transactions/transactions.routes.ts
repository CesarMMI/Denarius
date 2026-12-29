import { Routes } from '@angular/router';

export const transactionsRoutes: Routes = [
	{
		path: '',
		title: 'Transações',
		loadComponent: () => import('./pages/transactions-page/transactions-page').then((m) => m.TransactionsPage),
	},
];
