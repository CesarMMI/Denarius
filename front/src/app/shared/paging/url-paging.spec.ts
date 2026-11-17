import { httpResource, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PagedList } from './paged-list';
import { urlPaging } from './url-paging';

const url = 'http://api/things';

/** A list paged by `urlPaging`, reset by its filter, as a page uses it. */
@Component({ template: '' })
class Host {
	readonly filter = signal('');
	readonly paging = urlPaging(() => this.filter());
	readonly list = httpResource<PagedList<string>>(() => {
		const { page, pageSize } = this.paging.request();
		return { url, params: { filter: this.filter(), page, pageSize } };
	});

	constructor() {
		this.paging.watch(this.list);
	}
}

describe('urlPaging', () => {
	let router: Router;
	let httpTesting: HttpTestingController;
	let host: Host;

	beforeEach(() => {
		TestBed.configureTestingModule({
			providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
		});
		router = TestBed.inject(Router);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	async function open(address = '/') {
		await router.navigateByUrl(address);
		host = TestBed.createComponent(Host).componentInstance;
	}

	/** Lets the answers and the effects run: an answer reaches the resource after a macrotask. */
	async function settle() {
		await new Promise((resolve) => setTimeout(resolve));
		TestBed.tick();
	}

	async function expectList(): Promise<TestRequest> {
		await settle();
		return httpTesting.expectOne((req) => req.url === url);
	}

	async function expectNoListRequest() {
		await settle();
		httpTesting.expectNone((req) => req.url === url);
	}

	function asked(req: TestRequest) {
		const params = req.request.params;
		return { filter: params.get('filter'), page: params.get('page'), pageSize: params.get('pageSize') };
	}

	/** A page of `count` items out of `total`. */
	function page(count: number, total: number): PagedList<string> {
		return { items: Array.from({ length: count }, (_, i) => `item ${i}`), total };
	}

	/** Waits for the address the effect writes. */
	async function address() {
		await settle();
		await settle();
		return router.url;
	}

	describe('reading the address', () => {
		it('should start at the first page of 10 without params', async () => {
			await open();

			expect(asked(await expectList())).toEqual({ filter: '', page: '1', pageSize: '10' });
			expect(host.paging.request()).toEqual({ page: 1, pageSize: 10 });
		});

		it('should start at the page and size of the address', async () => {
			await open('/?page=3&pageSize=25');

			expect(asked(await expectList())).toEqual({ filter: '', page: '3', pageSize: '25' });
		});

		it.each([
			['page=abc', 'page'],
			['page=0', 'page'],
			['page=-1', 'page'],
			['page=1.5', 'page'],
			['page=2147483648', 'page'],
			['pageSize=20', 'pageSize'],
			['pageSize=0', 'pageSize'],
			['pageSize=100x', 'pageSize'],
		])('should ignore %s and drop it from the address', async (query) => {
			await open(`/?${query}&month=2026-09`);

			expect(asked(await expectList())).toEqual({ filter: '', page: '1', pageSize: '10' });
			expect(await address()).toBe('/?month=2026-09');
		});

		it('should accept the largest page the API takes', async () => {
			await open('/?page=2147483647');

			expect(asked(await expectList()).page).toBe('2147483647');
		});

		it('should follow a new address on the same page, back to the first page when it has none', async () => {
			await open('/?page=2');
			(await expectList()).flush(page(10, 60));

			await router.navigateByUrl('/?categoryId=x');
			expect(asked(await expectList()).page).toBe('1');

			await router.navigateByUrl('/?page=4');
			expect(asked(await expectList()).page).toBe('4');
		});
	});

	describe('writing the address', () => {
		it('should put a page other than the first in the address, keeping the other params', async () => {
			await open('/?categoryId=x');
			(await expectList()).flush(page(10, 60));

			host.paging.change({ pageIndex: 1, pageSize: 10, previousPageIndex: 0, length: 60 });

			expect(asked(await expectList())).toEqual({ filter: '', page: '2', pageSize: '10' });
			expect(await address()).toBe('/?categoryId=x&page=2');
		});

		it('should replace the address, without a new history entry', async () => {
			await open();
			(await expectList()).flush(page(10, 60));
			const navigate = vi.spyOn(router, 'navigate');

			host.paging.change({ pageIndex: 1, pageSize: 10, previousPageIndex: 0, length: 60 });
			await address();

			expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ replaceUrl: true }));
			await expectList();
		});

		it('should keep the page of a new size that holds the first item, and leave the first page out of the address', async () => {
			await open('/?page=3');
			(await expectList()).flush(page(10, 60));

			// From items 21–30, Material picks the page of 25 that holds item 21: the first.
			host.paging.change({ pageIndex: 0, pageSize: 25, previousPageIndex: 2, length: 60 });

			expect(host.paging.request()).toEqual({ page: 1, pageSize: 25 });
			expect(asked(await expectList())).toEqual({ filter: '', page: '1', pageSize: '25' });
			expect(await address()).toBe('/?pageSize=25');
		});

		it('should keep going back to the first page before the address of the second lands', async () => {
			await open();
			(await expectList()).flush(page(10, 60));

			host.paging.change({ pageIndex: 1, pageSize: 10, previousPageIndex: 0, length: 60 });
			TestBed.tick();
			host.paging.change({ pageIndex: 0, pageSize: 10, previousPageIndex: 1, length: 60 });
			TestBed.tick();

			expect(await address()).toBe('/');
			expect(host.paging.request()).toEqual({ page: 1, pageSize: 10 });
			httpTesting
				.match((req) => req.url === url)
				.filter((req) => !req.cancelled)
				.forEach((req) => req.flush(page(10, 60)));
		});

		it('should not ask again for the page in use', async () => {
			await open('/?page=2');
			(await expectList()).flush(page(10, 60));

			host.paging.change({ pageIndex: 1, pageSize: 10, previousPageIndex: 1, length: 60 });

			await expectNoListRequest();
		});

		it('should not touch the address when it already says the page in use', async () => {
			await open('/?page=2');
			const navigate = vi.spyOn(router, 'navigate');
			(await expectList()).flush(page(10, 60));
			await address();

			expect(navigate).not.toHaveBeenCalled();
		});
	});

	describe('resetting', () => {
		it('should go back to the first page, keeping the size, in a single request', async () => {
			await open('/?page=3&pageSize=25');
			(await expectList()).flush(page(10, 60));

			host.filter.set('x');

			expect(asked(await expectList())).toEqual({ filter: 'x', page: '1', pageSize: '25' });
			expect(await address()).toBe('/?pageSize=25');
		});

		it('should keep the page of the address while the filter keeps its first value', async () => {
			await open('/?page=2');

			expect(asked(await expectList()).page).toBe('2');
			expect(await address()).toBe('/?page=2');
		});
	});

	describe('watching the list', () => {
		it('should know the total once the list arrives', async () => {
			await open();
			expect(host.paging.total()).toBe(0);

			(await expectList()).flush(page(10, 60));
			await settle();

			expect(host.paging.total()).toBe(60);
		});

		it('should keep the last total while another page loads', async () => {
			await open();
			(await expectList()).flush(page(10, 60));
			await settle();

			host.paging.change({ pageIndex: 1, pageSize: 10, previousPageIndex: 0, length: 60 });
			const next = await expectList();

			expect(host.paging.total()).toBe(60);
			next.flush(page(10, 61));
			await settle();
			expect(host.paging.total()).toBe(61);
		});

		it('should forget the total when the list fails', async () => {
			await open();
			(await expectList()).flush(page(10, 60));
			await settle();

			host.list.reload();
			(await expectList()).flush(null, { status: 500, statusText: 'Server Error' });
			await settle();

			expect(host.paging.total()).toBe(0);
		});

		it('should go to the last page when the page in use is past it', async () => {
			await open('/?page=99');

			(await expectList()).flush(page(0, 25));

			expect(asked(await expectList())).toEqual({ filter: '', page: '3', pageSize: '10' });
			expect(await address()).toBe('/?page=3');
		});

		it('should stay on the first page when the list is empty', async () => {
			await open();

			(await expectList()).flush(page(0, 0));

			await expectNoListRequest();
			expect(host.paging.request()).toEqual({ page: 1, pageSize: 10 });
		});

		it('should not correct the page by the last total while a new size loads', async () => {
			await open('/?page=6');
			(await expectList()).flush(page(10, 60));

			// The old total (60) would put page 6 of 25 past the end; only the new answer may decide.
			host.paging.change({ pageIndex: 5, pageSize: 25, previousPageIndex: 5, length: 60 });
			const next = await expectList();
			await expectNoListRequest();

			next.flush(page(0, 60));
			expect(asked(await expectList())).toEqual({ filter: '', page: '3', pageSize: '25' });
		});
	});
});
