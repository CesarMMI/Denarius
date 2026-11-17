import { HttpClient, HttpErrorResponse, HttpParams, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { fetchAllPages } from './fetch-all-pages';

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
