import { routes } from '../app.routes';
import { leaveImportGuard } from './leave-import.guard';
import { ImportPage } from './pages/import-page/import-page';
import { LayoutsPage } from './pages/layouts-page/layouts-page';
import { transactionImportRoutes } from './transaction-import.routes';

describe('transaction import routes', () => {
	it('should open the import page, guarded against leaving with a preview on screen', async () => {
		const [route] = transactionImportRoutes;

		expect(route.path).toBe('');
		expect(route.canDeactivate).toEqual([leaveImportGuard]);
		expect(await route.loadComponent!()).toBe(ImportPage);
	});

	it('should open the layouts page on demand, with no guard, next to the import page', async () => {
		const route = transactionImportRoutes.find((candidate) => candidate.path === 'layouts')!;

		expect(route.canDeactivate).toBeUndefined();
		expect(route.component).toBeUndefined();
		expect(await route.loadComponent!()).toBe(LayoutsPage);
	});

	it('should serve /transactions/import, loaded on demand, before the transactions route', async () => {
		const paths = routes.map((route) => route.path);
		const route = routes.find((candidate) => candidate.path === 'transactions/import')!;

		expect(paths.indexOf('transactions/import')).toBeLessThan(paths.indexOf('transactions'));
		expect(route.component).toBeUndefined();
		expect(await route.loadChildren!()).toBe(transactionImportRoutes);
	});
});
