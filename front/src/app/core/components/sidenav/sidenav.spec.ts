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
					{ path: 'transactions/import', component: Blank },
					{ path: 'transactions/import/layouts', component: Blank },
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

	function activeLinks() {
		return Array.from(
			(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('a.mdc-list-item--activated'),
		).map((link) => link.textContent?.trim());
	}

	it('should mark "Transações" on the transactions page, on the import page and on the layouts page', async () => {
		const router = TestBed.inject(Router);

		await router.navigateByUrl('/transactions');
		await fixture.whenStable();
		expect(activeLinks()).toEqual(['receipt_long Transações']);

		await router.navigateByUrl('/transactions/import');
		await fixture.whenStable();
		expect(activeLinks()).toEqual(['receipt_long Transações']);

		await router.navigateByUrl('/transactions/import/layouts');
		await fixture.whenStable();
		expect(activeLinks()).toEqual(['receipt_long Transações']);

		await router.navigateByUrl('/categories');
		await fixture.whenStable();
		expect(activeLinks()).toEqual(['sell Categorias']);
	});
});
