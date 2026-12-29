import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { routes } from './app.routes';
import { provideNavigation } from './core/providers/navigation.providers';
// Loads the pages and their Material dependencies at import time, as the other specs do,
// so the tests only time the navigation.
import './categories/pages/categories-page/categories-page';
import './reports/pages/reports-page/reports-page';
import './transaction-import/pages/import-page/import-page';
import './transaction-import/pages/layouts-page/layouts-page';
import './transactions/pages/transactions-page/transactions-page';
import { AccountsPage } from './accounts/pages/accounts-page/accounts-page';
import { accountsRoutes } from './accounts/accounts.routes';
import { categoriesRoutes } from './categories/categories.routes';
import { leaveFormGuard } from './shared/unsaved-changes/leave-form.guard';
import { transactionsRoutes } from './transactions/transactions.routes';

describe('routes', () => {
	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideNavigation(routes)] });
	});

	it('should open the transactions page at the root', async () => {
		const router = TestBed.inject(Router);

		expect(await router.navigateByUrl('')).toBe(true);

		expect(router.url).toBe('/transactions');
	});

	it('should open the accounts page at /accounts, loaded on demand', async () => {
		const router = TestBed.inject(Router);

		expect(await router.navigateByUrl('/accounts')).toBe(true);

		expect(router.url).toBe('/accounts');
		const route = routes.find((r) => r.path === 'accounts')!;
		expect(route.component).toBeUndefined();
		expect(await route.loadChildren!()).toBe(accountsRoutes);
		expect(await accountsRoutes[0].loadComponent!()).toBe(AccountsPage);
	});

	it.each([
		['transactions', transactionsRoutes],
		['categories', categoriesRoutes],
		['accounts', accountsRoutes],
	])('should guard the page of /%s against losing what was typed in a dialog', (_, [route]) => {
		expect(route.canDeactivate).toEqual([leaveFormGuard]);
	});

	it.each([
		['/transactions', 'Transações'],
		['/categories', 'Categorias'],
		['/accounts', 'Contas'],
		['/reports', 'Relatórios'],
		['/import', 'Importar transações'],
		['/import/layouts', 'Layouts de importação'],
	])('should name the tab of %s as the page, "%s"', async (address, name) => {
		await TestBed.inject(Router).navigateByUrl(address);

		expect(TestBed.inject(Title).getTitle()).toBe(`${name} · Denarius`);
	});

	it.each(['/transacoes', '/transactions/1', '/import/layouts/1', '/transactions/import/1', '/accounts/a/b'])(
		'should open the transactions page at %s, which does not exist',
		async (address) => {
			const router = TestBed.inject(Router);

			expect(await router.navigateByUrl(address)).toBe(true);

			expect(router.url).toBe('/transactions');
		},
	);

	it('should keep the query of an address that does not exist, for the filters of the transactions', async () => {
		const router = TestBed.inject(Router);

		await router.navigateByUrl('/transacoes?month=2026-11');

		expect(router.url).toBe('/transactions?month=2026-11');
	});

	it('should not go through an address that does not exist with the "Voltar" of the browser', async () => {
		const router = TestBed.inject(Router);
		const location = TestBed.inject(Location);
		await router.navigateByUrl('/accounts');
		await router.navigateByUrl('/transacoes');
		expect(location.path()).toBe('/transactions');

		location.back();

		expect(location.path()).toBe('/accounts');
	});
});
