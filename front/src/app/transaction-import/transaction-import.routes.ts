import { Routes } from '@angular/router';
import { leaveImportGuard } from './leave-import.guard';

export const transactionImportRoutes: Routes = [
	{
		path: '',
		canDeactivate: [leaveImportGuard],
		loadComponent: () => import('./pages/import-page/import-page').then((m) => m.ImportPage),
	},
	{
		path: 'layouts',
		loadComponent: () => import('./pages/layouts-page/layouts-page').then((m) => m.LayoutsPage),
	},
];
