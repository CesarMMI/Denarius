import { Location } from '@angular/common';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Sort } from '@angular/material/sort';
import { convertToParamMap, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { provideNavigation } from '../../core/providers/navigation.providers';
import { keepInAddress, oneOf, readFlag, readSort, writeFlag, writeMonth, writeSort } from './keep-in-address';

let page: ListPage;

/** A page with a filter in the address, one kept out of it and nothing else. */
@Component({ template: '' })
class ListPage {
	readonly type = signal('');
	readonly text = signal('');
	reads = 0;

	constructor() {
		// eslint-disable-next-line @typescript-eslint/no-this-alias
		page = this;
		keepInAddress({
			read: (params) => {
				this.reads++;
				this.type.set(oneOf(params.get('type'), ['in', 'out']));
				this.text.set('');
			},
			write: () => ({ type: this.type() || null }),
		});
	}
}

@Component({ template: '' })
class OtherPage {}

@Component({ template: '<router-outlet />', imports: [RouterOutlet] })
class Root {}

describe('keepInAddress', () => {
	let router: Router;
	let location: Location;
	let leave: boolean;
	let openLazy: () => void;

	beforeEach(() => {
		leave = true;
		TestBed.configureTestingModule({
			providers: [
				provideNavigation([
					{ path: 'list', component: ListPage, canDeactivate: [() => leave] },
					{ path: 'other', component: OtherPage },
					{
						path: 'lazy',
						loadComponent: () => new Promise<typeof OtherPage>((resolve) => (openLazy = () => resolve(OtherPage))),
					},
				]),
			],
		});
		router = TestBed.inject(Router);
		location = TestBed.inject(Location);
		TestBed.createComponent(Root);
		router.initialNavigation();
	});

	/** Lets the router answer: it takes a change of the history in a timeout. */
	async function settle() {
		TestBed.tick();
		await new Promise((resolve) => setTimeout(resolve, 20));
		TestBed.tick();
	}

	async function open(address: string) {
		await router.navigateByUrl(address);
		await settle();
	}

	async function choose(type: string) {
		page.type.set(type);
		await settle();
	}

	async function press(button: 'back' | 'forward') {
		location[button]();
		await settle();
	}

	it('should start with what the address says, and leave it as it is', async () => {
		await open('/list?type=out&other=1');

		expect(page.type()).toBe('out');
		expect(location.path()).toBe('/list?type=out&other=1');
	});

	it('should take an invalid value for the default, and out of the address', async () => {
		await open('/list?type=xyz&other=1');

		expect(page.type()).toBe('');
		expect(location.path()).toBe('/list?other=1');
	});

	it('should write a change in the address, keeping the other parameters', async () => {
		await open('/list?other=1');

		await choose('in');

		expect(location.path()).toBe('/list?other=1&type=in');
	});

	it('should leave a default out of the address', async () => {
		await open('/list?type=in');

		await choose('');

		expect(location.path()).toBe('/list');
	});

	it('should not add an entry to the history: "Voltar" leaves the page, and "Avançar" brings it as it was', async () => {
		await open('/other');
		await open('/list');
		await choose('in');
		await choose('out');

		await press('back');
		expect(location.path()).toBe('/other');

		await press('forward');
		expect(location.path()).toBe('/list?type=out');
		expect(page.type()).toBe('out');
	});

	it('should not read back what it wrote, so what is kept out of the address stays', async () => {
		await open('/list');
		page.text.set('feira');

		await choose('in');

		expect(page.text()).toBe('feira');
		expect(page.reads).toBe(1);
	});

	it('should end with the last change when one comes before the address of the other lands', async () => {
		await open('/list');

		page.type.set('in');
		TestBed.tick();
		page.type.set('out');
		await settle();
		await settle();

		expect(page.type()).toBe('out');
		expect(location.path()).toBe('/list?type=out');
	});

	it('should end without the change when it is undone before its address lands', async () => {
		await open('/list');

		page.type.set('in');
		TestBed.tick();
		page.type.set('');
		await settle();
		await settle();

		expect(page.type()).toBe('');
		expect(location.path()).toBe('/list');
	});

	it('should follow a new address of the same page, as the menu gives, and come back with "Voltar"', async () => {
		await open('/list?type=in');
		page.text.set('feira');

		await open('/list');
		expect([page.type(), page.text()]).toEqual(['', '']);

		await press('back');
		expect(page.type()).toBe('in');
		expect(location.path()).toBe('/list?type=in');
	});

	it('should clear what is kept out of the address when the menu asks for the address in use', async () => {
		await open('/list');
		page.text.set('feira');

		await open('/list');

		expect(page.text()).toBe('');
	});

	it('should change nothing when leaving is refused and the history comes back to the page', async () => {
		await open('/other');
		await open('/list?type=in');
		page.text.set('feira');
		leave = false;

		await press('back');

		expect(location.path()).toBe('/list?type=in');
		expect([page.type(), page.text()]).toEqual(['in', 'feira']);
		expect(page.reads).toBe(1);
	});

	it('should not cancel the way to another page with a change made while that one is downloaded', async () => {
		await open('/list');
		const leaving = router.navigateByUrl('/lazy');
		await settle();

		await choose('in');
		openLazy();

		expect(await leaving).toBe(true);
		expect(location.path()).toBe('/lazy');
	});

	it('should write a change made on the way to another page once that is refused', async () => {
		await open('/list');
		leave = false;
		const leaving = router.navigateByUrl('/other');
		page.type.set('in');

		expect(await leaving).toBe(false);
		await settle();

		expect(location.path()).toBe('/list?type=in');
	});

	it('should navigate in the same update as the change, so nothing started after it is cancelled', async () => {
		await open('/list');
		let starts = 0;
		router.events.subscribe((event) => event instanceof NavigationStart && starts++);

		page.type.set('in');
		TestBed.tick();
		expect(starts).toBe(1);

		await settle();
		expect(starts).toBe(1);
	});
});

describe('the values of the address', () => {
	const byDefault: Sort = { active: 'date', direction: 'desc' };

	function sort(address: Record<string, string>) {
		return readSort(convertToParamMap(address), ['date', 'value'], byDefault);
	}

	it('should read a sort by a column of the list', () => {
		expect(sort({ orderBy: 'value', asc: 'true' })).toEqual({ active: 'value', direction: 'asc' });
		expect(sort({ orderBy: 'date', asc: 'false' })).toEqual({ active: 'date', direction: 'desc' });
	});

	it.each<Record<string, string>>([
		{},
		{ orderBy: 'value' },
		{ asc: 'true' },
		{ orderBy: 'id', asc: 'true' },
		{ orderBy: 'value', asc: '1' },
	])('should read %o as the default sort', (address) => {
		expect(sort(address)).toEqual(byDefault);
	});

	it('should write a sort, but not the default one', () => {
		expect(writeSort({ active: 'date', direction: 'asc' }, byDefault)).toEqual({ orderBy: 'date', asc: 'true' });
		expect(writeSort({ active: 'value', direction: 'desc' }, byDefault)).toEqual({ orderBy: 'value', asc: 'false' });
		expect(writeSort({ active: 'date', direction: 'desc' }, byDefault)).toEqual({ orderBy: null, asc: null });
	});

	it('should read and write a filter of two choices', () => {
		expect(['true', 'false', 'sim', '', null].map(readFlag)).toEqual([true, false, '', '', '']);
		expect([true, false, '' as const, undefined].map(writeFlag)).toEqual(['true', 'false', null, null]);
	});

	it('should write a month, but not the current one in São Paulo', () => {
		// 31/10/2026, 23:00 in São Paulo: already November in UTC.
		vi.useFakeTimers({ now: new Date('2026-11-01T02:00:00Z'), toFake: ['Date'] });

		expect(writeMonth(new Date(2026, 9, 1))).toBeNull();
		expect(writeMonth(new Date(2026, 10, 1))).toBe('2026-11');
		expect(writeMonth(null)).toBeNull();
		vi.useRealTimers();
	});
});
