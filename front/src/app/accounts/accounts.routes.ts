import { Routes } from '@angular/router';
import { leaveFormGuard } from '../shared/unsaved-changes/leave-form.guard';

export const accountsRoutes: Routes = [
	{
		path: '',
		title: 'Contas',
		canDeactivate: [leaveFormGuard],
		loadComponent: () => import('./pages/accounts-page/accounts-page').then((m) => m.AccountsPage),
	},
];
