import { Routes } from '@angular/router';
import { LEAVE_FORM } from '../shared/unsaved-changes/leave-form.guard';

export const transactionsRoutes: Routes = [
	{
		path: '',
		title: 'Transações',
		...LEAVE_FORM,
		loadComponent: () => import('./pages/transactions-page/transactions-page').then((m) => m.TransactionsPage),
	},
];
