import { Routes } from '@angular/router';
import { leaveFormGuard } from '../shared/unsaved-changes/leave-form.guard';

export const transactionsRoutes: Routes = [
	{
		path: '',
		title: 'Transações',
		canDeactivate: [leaveFormGuard],
		loadComponent: () => import('./pages/transactions-page/transactions-page').then((m) => m.TransactionsPage),
	},
];
