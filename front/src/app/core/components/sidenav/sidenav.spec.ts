import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { Sidenav } from './sidenav';

@Component({ template: '' })
class Blank {}

describe('Sidenav', () => {
	let component: Sidenav;
	let fixture: ComponentFixture<Sidenav>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [Sidenav],
			providers: [
				provideRouter([
					{ path: 'import', component: Blank },
					{ path: 'import/layouts', component: Blank },
					{ path: 'transactions', component: Blank },
					{ path: 'categories', component: Blank },
				]),
			],
		}).compileComponents();

		fixture = TestBed.createComponent(Sidenav);
		component = fixture.componentInstance;
		await fixture.whenStable();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	function links() {
		return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a[mat-list-item]'));
	}

	/** The icon of a link, which is a drawing, and its text. */
	function section(link: HTMLAnchorElement) {
		return `${link.querySelector('mat-icon')?.getAttribute('data-mat-icon-name')} ${link.textContent?.trim()}`;
	}

	function activeLinks() {
		return links()
			.filter((link) => link.classList.contains('mdc-list-item--activated'))
			.map(section);
	}

	it('should list the sections in order, with "Importação" after "Transações"', () => {
		expect(links().map(section)).toEqual([
			'insights Relatórios',
			'receipt_long Transações',
			'upload_file Importação',
			'sell Categorias',
			'account_balance_wallet Contas',
		]);
		expect(links().map((link) => link.getAttribute('href'))).toEqual([
			'/reports',
			'/transactions',
			'/import',
			'/categories',
			'/accounts',
		]);
	});

	it('should mark "Importação" on the import page and on the layouts page, and "Transações" only on its page', async () => {
		const router = TestBed.inject(Router);

		await router.navigateByUrl('/transactions');
		await fixture.whenStable();
		expect(activeLinks()).toEqual(['receipt_long Transações']);

		await router.navigateByUrl('/import');
		await fixture.whenStable();
		expect(activeLinks()).toEqual(['upload_file Importação']);

		await router.navigateByUrl('/import/layouts');
		await fixture.whenStable();
		expect(activeLinks()).toEqual(['upload_file Importação']);

		await router.navigateByUrl('/categories');
		await fixture.whenStable();
		expect(activeLinks()).toEqual(['sell Categorias']);
	});
});
