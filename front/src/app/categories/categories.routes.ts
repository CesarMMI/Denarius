import { Routes } from '@angular/router';
import { LEAVE_FORM } from '../shared/unsaved-changes/leave-form.guard';

export const categoriesRoutes: Routes = [
	{
		path: '',
		title: 'Categorias',
		...LEAVE_FORM,
		loadComponent: () => import('./pages/categories-page/categories-page').then((m) => m.CategoriesPage),
	},
];
