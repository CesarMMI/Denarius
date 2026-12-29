import { Routes } from '@angular/router';

export const categoriesRoutes: Routes = [
	{
		path: '',
		title: 'Categorias',
		loadComponent: () => import('./pages/categories-page/categories-page').then((m) => m.CategoriesPage),
	},
];
