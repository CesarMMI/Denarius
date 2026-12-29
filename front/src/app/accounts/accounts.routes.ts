import { Routes } from '@angular/router';

export const accountsRoutes: Routes = [
	{
		path: '',
		title: 'Contas',
		loadComponent: () => import('./pages/accounts-page/accounts-page').then((m) => m.AccountsPage),
	},
];
