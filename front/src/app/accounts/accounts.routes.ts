import { Routes } from '@angular/router';
import { LEAVE_FORM } from '../shared/unsaved-changes/leave-form.guard';

export const accountsRoutes: Routes = [
	{
		path: '',
		title: 'Contas',
		...LEAVE_FORM,
		loadComponent: () => import('./pages/accounts-page/accounts-page').then((m) => m.AccountsPage),
	},
];
