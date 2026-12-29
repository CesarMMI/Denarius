import { Location } from '@angular/common';
import { provideLocationMocks, SpyLocation } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../app.routes';
import { leaveFormGuard } from '../shared/unsaved-changes/leave-form.guard';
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

	it('should open the layouts page on demand, guarded against losing what was typed in a dialog, next to the import page', async () => {
		const route = transactionImportRoutes.find((candidate) => candidate.path === 'layouts')!;

		expect(route.canDeactivate).toEqual([leaveFormGuard]);
		expect(route.component).toBeUndefined();
		expect(await route.loadComponent!()).toBe(LayoutsPage);
	});

	it('should serve /import, loaded on demand', async () => {
		const route = routes.find((candidate) => candidate.path === 'import')!;

		expect(route.component).toBeUndefined();
		expect(await route.loadChildren!()).toBe(transactionImportRoutes);
	});

	describe('old addresses', () => {
		let router: Router;
		let location: SpyLocation;

		beforeEach(() => {
			TestBed.configureTestingModule({ providers: [provideRouter(routes), provideLocationMocks()] });
			router = TestBed.inject(Router);
			location = TestBed.inject(Location) as SpyLocation;
		});

		it('should redirect /transactions/import before the transactions route takes it', () => {
			const paths = routes.map((route) => route.path);

			expect(paths.indexOf('transactions/import')).toBeLessThan(paths.indexOf('transactions'));
		});

		it('should open /import from /transactions/import', async () => {
			expect(await router.navigateByUrl('/transactions/import')).toBe(true);

			expect(router.url).toBe('/import');
			expect(location.path()).toBe('/import');
		});

		it('should open /import/layouts from /transactions/import/layouts, keeping the page and its size', async () => {
			expect(await router.navigateByUrl('/transactions/import/layouts?page=2&pageSize=25')).toBe(true);

			expect(router.url).toBe('/import/layouts?page=2&pageSize=25');
			expect(location.path()).toBe('/import/layouts?page=2&pageSize=25');
		});

		it('should leave the old address out of the history', async () => {
			await router.navigateByUrl('/accounts');
			await router.navigateByUrl('/transactions/import/layouts');

			expect(location.urlChanges).toEqual(['/accounts', '/import/layouts']);
		});
	});
});
