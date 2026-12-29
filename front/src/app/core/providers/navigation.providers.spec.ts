import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { provideNavigation } from './navigation.providers';

@Component({ template: '' })
class Page {}

describe('provideNavigation', () => {
	let router: Router;
	let location: Location;
	let leave: boolean;

	beforeEach(async () => {
		leave = false;
		TestBed.configureTestingModule({
			providers: [
				provideNavigation([
					{ path: 'reports', component: Page, title: 'Relatórios' },
					{ path: 'accounts', component: Page },
					{ path: 'import', component: Page, canDeactivate: [() => leave] },
				]),
			],
		});
		router = TestBed.inject(Router);
		location = TestBed.inject(Location);
		router.initialNavigation();
		for (const page of ['/reports', '/accounts', '/import']) await router.navigateByUrl(page);
	});

	/** The browser's button, until the router answers it: the router takes the change of the address in a timeout. */
	async function press(button: 'back' | 'forward') {
		location[button]();
		await new Promise((resolve) => setTimeout(resolve, 20));
	}

	it('should stay on the page, with its address, when leaving it with "Voltar" is refused', async () => {
		await press('back');

		expect(router.url).toBe('/import');
		expect(location.path()).toBe('/import');
	});

	it('should go to the page before with "Voltar", however many times it was refused', async () => {
		await press('back');
		await press('back');
		leave = true;

		await press('back');

		expect(location.path()).toBe('/accounts');
		await press('back');
		expect(location.path()).toBe('/reports');
	});

	it('should keep the pages ahead when leaving is refused, for "Avançar" to reach them', async () => {
		leave = true;
		await router.navigateByUrl('/reports');
		await press('back');
		leave = false;
		await press('back');
		leave = true;

		await press('forward');

		expect(location.path()).toBe('/reports');
	});

	it('should name the page and the app in the title of the tab', async () => {
		leave = true;

		await router.navigateByUrl('/reports');

		expect(TestBed.inject(Title).getTitle()).toBe('Relatórios · Denarius');
	});

	it('should name only the app when the page has no title', () => {
		expect(TestBed.inject(Title).getTitle()).toBe('Denarius');
	});
});
