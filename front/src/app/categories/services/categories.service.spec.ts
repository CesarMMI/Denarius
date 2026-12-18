import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { buildCategory } from '../../shared/categories/category-fixture';
import { CategoriesService } from './categories.service';

describe('CategoriesService', () => {
	const baseUrl = 'categories';

	let service: CategoriesService;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		service = TestBed.inject(CategoriesService);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	describe('list', () => {
		/** Asks for a page of the list and returns the request the service sent. */
		function ask(...args: Parameters<CategoriesService['list']>) {
			service.list(...args).subscribe();
			return httpTesting.expectOne((req) => req.method === 'GET' && req.url === baseUrl);
		}

		it('should GET the categories endpoint without params by default', () => {
			const req = ask();
			expect(req.request.params.keys()).toEqual([]);
			req.flush({ items: [], total: 0 });
		});

		it('should answer with the page the API sent', () => {
			const category = buildCategory();
			let response: unknown;
			service.list().subscribe((value) => (response = value));

			httpTesting.expectOne(baseUrl).flush({ items: [category], total: 61 });

			expect(response).toEqual({ items: [category], total: 61 });
		});

		it('should skip empty filters', () => {
			const req = ask({ name: '', withTransaction: '', month: null });
			expect(req.request.params.keys()).toEqual([]);
			req.flush({ items: [], total: 0 });
		});

		it('should send the sort as orderBy and asc', () => {
			const req = ask({}, { active: 'balance', direction: 'desc' });
			expect(req.request.params.toString()).toBe('orderBy=balance&asc=false');
			req.flush({ items: [], total: 0 });
		});

		it.each([true, false])('should send withTransaction=%s', (withTransaction) => {
			const req = ask({ withTransaction });
			expect(req.request.params.get('withTransaction')).toBe(String(withTransaction));
			req.flush({ items: [], total: 0 });
		});

		it('should send every filter together, with the first day of the month as dateRef', () => {
			const req = ask(
				{ name: 'merc', withTransaction: true, month: new Date(2026, 8, 1) },
				{ active: 'name', direction: 'asc' },
			);
			expect(req.request.params.toString()).toBe(
				'name=merc&withTransaction=true&dateRef=2026-09-01&orderBy=name&asc=true',
			);
			req.flush({ items: [], total: 0 });
		});

		it('should ask for the page and its size', () => {
			const req = ask({}, { active: 'name', direction: 'asc' }, { page: 3, pageSize: 25 });
			expect(req.request.params.toString()).toBe('orderBy=name&asc=true&page=3&pageSize=25');
			req.flush({ items: [], total: 0 });
		});

		it('should fail with the HTTP error when the API refuses', () => {
			let failed = false;
			service.list().subscribe({ error: () => (failed = true) });

			httpTesting.expectOne(baseUrl).flush(null, { status: 500, statusText: 'Server Error' });

			expect(failed).toBe(true);
		});
	});

	it('create should POST name and color', () => {
		const category = buildCategory();
		let response: unknown;
		service.create({ name: category.name, color: category.color }).subscribe((value) => (response = value));

		const req = httpTesting.expectOne(baseUrl);
		expect(req.request.method).toBe('POST');
		expect(req.request.body).toEqual({ name: category.name, color: category.color });
		req.flush(category, { status: 201, statusText: 'Created' });
		expect(response).toEqual(category);
	});

	it('update should PUT name and color to the category', () => {
		const category = buildCategory({ name: 'Feira' });
		let response: unknown;
		service.update(category.id, { name: 'Feira', color: category.color }).subscribe((value) => (response = value));

		const req = httpTesting.expectOne(`${baseUrl}/${category.id}`);
		expect(req.request.method).toBe('PUT');
		expect(req.request.body).toEqual({ name: 'Feira', color: category.color });
		req.flush(category);
		expect(response).toEqual(category);
	});

	it('delete should DELETE the category', () => {
		const category = buildCategory();
		let completed = false;
		service.delete(category.id).subscribe({ complete: () => (completed = true) });

		const req = httpTesting.expectOne(`${baseUrl}/${category.id}`);
		expect(req.request.method).toBe('DELETE');
		req.flush(null, { status: 204, statusText: 'No Content' });
		expect(completed).toBe(true);
	});
});
