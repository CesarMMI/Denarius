import { Routes } from '@angular/router';
import { LEAVE_FORM } from '../shared/unsaved-changes/leave-form.guard';
import { leaveImportGuard } from './leave-import.guard';

export const transactionImportRoutes: Routes = [
	{
		path: '',
		title: 'Importar transações',
		canDeactivate: [leaveImportGuard],
		loadComponent: () => import('./pages/import-page/import-page').then((m) => m.ImportPage),
	},
	{
		path: 'layouts',
		title: 'Layouts de importação',
		...LEAVE_FORM,
		loadComponent: () => import('./pages/layouts-page/layouts-page').then((m) => m.LayoutsPage),
	},
];
