import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';

@Component({ template: '' })
class Blank {}

describe('AppComponent', () => {
	let fixture: ComponentFixture<App>;

	beforeEach(async () => {
		TestBed.configureTestingModule({
			providers: [
				provideRouter([
					{ path: 'transactions', component: Blank },
					{ path: 'import', component: Blank },
					{ path: 'import/layouts', component: Blank },
					{ path: 'categories', component: Blank },
					{ path: 'reports', component: Blank },
					{ path: 'accounts', component: Blank },
				]),
			],
		});
		fixture = TestBed.createComponent(App);
		await fixture.whenStable();
	});

	function links() {
		return Array.from(fixture.nativeElement.querySelectorAll('mat-nav-list a') as NodeListOf<HTMLAnchorElement>);
	}

	it('should link every page from the side menu', () => {
		expect(links().map((a) => a.getAttribute('href'))).toEqual([
			'/reports',
			'/transactions',
			'/import',
			'/categories',
			'/accounts',
		]);
		expect(links().map((a) => a.textContent)).toEqual([
			expect.stringContaining('Relatórios'),
			expect.stringContaining('Transações'),
			expect.stringContaining('Importação'),
			expect.stringContaining('Categorias'),
			expect.stringContaining('Contas'),
		]);
	});

	it('should mark only the accounts link on the accounts page', async () => {
		await TestBed.inject(Router).navigateByUrl('/accounts');
		await fixture.whenStable();

		const current = links().filter((a) => a.getAttribute('aria-current') === 'page');
		expect(current.map((a) => a.getAttribute('href'))).toEqual(['/accounts']);
	});

	it('should mark the reports link on the reports page', async () => {
		await TestBed.inject(Router).navigateByUrl('/reports');
		await fixture.whenStable();

		const current = links().filter((a) => a.getAttribute('aria-current') === 'page');
		expect(current.map((a) => a.getAttribute('href'))).toEqual(['/reports']);
	});

	it('should mark the link of the current page', async () => {
		await TestBed.inject(Router).navigateByUrl('/transactions');
		await fixture.whenStable();

		const current = links().filter((a) => a.getAttribute('aria-current') === 'page');
		expect(current.map((a) => a.getAttribute('href'))).toEqual(['/transactions']);
	});

	it('should mark only the import link on the import page and on the layouts page', async () => {
		for (const url of ['/import', '/import/layouts']) {
			await TestBed.inject(Router).navigateByUrl(url);
			await fixture.whenStable();

			const current = links().filter((a) => a.getAttribute('aria-current') === 'page');
			expect(current.map((a) => a.getAttribute('href'))).toEqual(['/import']);
		}
	});

	it('should keep the link marked as the current page when only the parameters of the address change', async () => {
		await TestBed.inject(Router).navigateByUrl('/accounts');
		await fixture.whenStable();
		await TestBed.inject(Router).navigateByUrl('/accounts?page=2');
		await fixture.whenStable();

		const current = links().filter((a) => a.getAttribute('aria-current') === 'page');
		expect(current.map((a) => a.getAttribute('href'))).toEqual(['/accounts']);
	});

	it('should mark only the categories link on the categories page', async () => {
		await TestBed.inject(Router).navigateByUrl('/categories');
		await fixture.whenStable();

		const current = links().filter((a) => a.getAttribute('aria-current') === 'page');
		expect(current.map((a) => a.getAttribute('href'))).toEqual(['/categories']);
		expect(current.map((a) => a.textContent)).toEqual([expect.stringContaining('Categorias')]);
	});
});
