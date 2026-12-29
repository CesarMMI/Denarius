import { Routes } from '@angular/router';
import { leaveFormGuard } from '../shared/unsaved-changes/leave-form.guard';

export const categoriesRoutes: Routes = [
	{
		path: '',
		title: 'Categorias',
		canDeactivate: [leaveFormGuard],
		loadComponent: () => import('./pages/categories-page/categories-page').then((m) => m.CategoriesPage),
	},
];
