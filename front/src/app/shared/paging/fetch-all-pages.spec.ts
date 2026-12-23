import { HttpClient, HttpErrorResponse, HttpParams, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { fetchAllPages, fetchWholeList } from './fetch-all-pages';

describe('fetchAllPages', () => {
	const url = 'http://api/things';

	let http: HttpClient;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		http = TestBed.inject(HttpClient);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	function range(from: number, to: number) {
		return Array.from({ length: to - from + 1 }, (_, i) => from + i);
	}

	function expectPage(page: number): TestRequest {
		return httpTesting.expectOne((req) => req.url === url && req.params.get('page') === String(page));
	}

	function run(params = new HttpParams()) {
		const result: { items?: number[]; error?: HttpErrorResponse; completed: boolean } = { completed: false };
		fetchAllPages<number>(http, url, params).subscribe({
			next: (items) => (result.items = items),
			error: (error: HttpErrorResponse) => (result.error = error),
			complete: () => (result.completed = true),
		});
		return result;
	}

	it('should ask for the first page of 100 only, when it holds every item', () => {
		const result = run();

		const first = expectPage(1);
		expect(first.request.params.get('pageSize')).toBe('100');
		first.flush({ items: range(1, 100), total: 100 });

		expect(result.items).toEqual(range(1, 100));
		expect(result.completed).toBe(true);
	});

	it('should give an empty list when there is no item', () => {
		const result = run();

		expectPage(1).flush({ items: [], total: 0 });

		expect(result.items).toEqual([]);
	});

	it('should ask for the remaining pages and join the items in page order', () => {
		const result = run();

		expectPage(1).flush({ items: range(1, 100), total: 250 });
		const third = expectPage(3);
		const second = expectPage(2);
		expect(second.request.params.get('pageSize')).toBe('100');
		third.flush({ items: range(201, 250), total: 250 });
		second.flush({ items: range(101, 200), total: 250 });

		expect(result.items).toEqual(range(1, 250));
	});

	it("should keep the caller's params on every page", () => {
		run(new HttpParams().set('orderBy', 'name').set('asc', true));

		const first = expectPage(1);
		expect(first.request.params.toString()).toBe('orderBy=name&asc=true&page=1&pageSize=100');
		first.flush({ items: range(1, 100), total: 101 });
		const second = expectPage(2);
		expect(second.request.params.toString()).toBe('orderBy=name&asc=true&page=2&pageSize=100');
		second.flush({ items: [101], total: 101 });
	});

	it('should fail when the first page fails', () => {
		const result = run();

		expectPage(1).flush(null, { status: 500, statusText: 'Server Error' });

		expect(result.error?.status).toBe(500);
		expect(result.items).toBeUndefined();
	});

	it('should fail as a whole when a later page fails, never giving a partial list', () => {
		const result = run();

		expectPage(1).flush({ items: range(1, 100), total: 300 });
		expectPage(2).flush({ items: range(101, 200), total: 300 });
		expectPage(3).flush(null, { status: 500, statusText: 'Server Error' });

		expect(result.error?.status).toBe(500);
		expect(result.items).toBeUndefined();
	});
});

describe('fetchWholeList', () => {
	const url = 'http://api/things';

	let http: HttpClient;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		http = TestBed.inject(HttpClient);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	/** The things numbered `from` to `to`. */
	function things(from: number, to: number) {
		return Array.from({ length: to - from + 1 }, (_, i) => ({ id: `t${from + i}` }));
	}

	function expectPage(page: number): TestRequest {
		return httpTesting.expectOne((req) => req.url === url && req.params.get('page') === String(page));
	}

	function run(params = new HttpParams()) {
		const result: { list?: { items: { id: string }[]; whole: boolean }; error?: HttpErrorResponse } = {};
		fetchWholeList<{ id: string }>(http, url, params).subscribe({
			next: (list) => (result.list = list),
			error: (error: HttpErrorResponse) => (result.error = error),
		});
		return result;
	}

	it("should give the items of a single page as the whole list, with the caller's params", () => {
		const result = run(new HttpParams().set('orderBy', 'name'));

		const first = expectPage(1);
		expect(first.request.params.toString()).toBe('orderBy=name&page=1&pageSize=100');
		first.flush({ items: things(1, 30), total: 30 });

		expect(result.list).toEqual({ items: things(1, 30), whole: true });
	});

	it('should join several pages in page order, as the whole list', () => {
		const result = run();

		expectPage(1).flush({ items: things(1, 100), total: 250 });
		expectPage(3).flush({ items: things(201, 250), total: 250 });
		expectPage(2).flush({ items: things(101, 200), total: 250 });

		expect(result.list).toEqual({ items: things(1, 250), whole: true });
	});

	it('should not repeat an item that two pages brought, and count it once towards the total', () => {
		const result = run();

		expectPage(1).flush({ items: things(1, 100), total: 150 });
		expectPage(2).flush({ items: things(100, 149), total: 150 });

		expect(result.list).toEqual({ items: things(1, 149), whole: false });
	});

	it('should not be whole when fewer items than the total came', () => {
		const result = run();

		expectPage(1).flush({ items: things(1, 100), total: 150 });
		expectPage(2).flush({ items: things(101, 140), total: 150 });

		expect(result.list).toEqual({ items: things(1, 140), whole: false });
	});

	it('should not be whole when the pages brought different totals', () => {
		const result = run();

		expectPage(1).flush({ items: things(1, 100), total: 150 });
		expectPage(2).flush({ items: things(101, 150), total: 149 });

		expect(result.list).toEqual({ items: things(1, 150), whole: false });
	});

	it('should fail as a whole when a page fails', () => {
		const result = run();

		expectPage(1).flush({ items: things(1, 100), total: 150 });
		expectPage(2).flush(null, { status: 500, statusText: 'Server Error' });

		expect(result.error?.status).toBe(500);
		expect(result.list).toBeUndefined();
	});
});
