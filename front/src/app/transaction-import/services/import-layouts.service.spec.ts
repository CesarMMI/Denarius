import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { buildImportLayout, buildImportReading } from '../testing/import-fixtures';
import { ImportLayout, ImportLayoutInput } from '../types/import-layout';
import { ImportLayoutsService } from './import-layouts.service';

const input: ImportLayoutInput = {
	name: 'Nubank',
	defaultAccountId: '7c1d2e3f-0000-4000-8000-0000000000c1',
	defaultCategoryId: null,
	reading: buildImportReading(),
};

describe('ImportLayoutsService', () => {
	const baseUrl = 'imports/layouts';

	let service: ImportLayoutsService;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		service = TestBed.inject(ImportLayoutsService);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	describe('list', () => {
		it('should target the layouts endpoint without params by default', () => {
			const request = service.list();
			expect(request.url).toBe(baseUrl);
			expect(request.params.toString()).toBe('');
		});

		it('should ask for the page and its size', () => {
			expect(service.list({ page: 2, pageSize: 25 }).params.toString()).toBe('page=2&pageSize=25');
		});
	});

	describe('listAll', () => {
		function run() {
			let layouts: ImportLayout[] | undefined;
			service.listAll().subscribe((value) => (layouts = value));
			return () => layouts;
		}

		function expectPage(page: number) {
			return httpTesting.expectOne((req) => req.url === baseUrl && req.params.get('page') === String(page));
		}

		it('should ask for the layouts in a single page of 100 when it holds them all', () => {
			const layouts = run();

			const req = expectPage(1);
			expect(req.request.params.toString()).toBe('page=1&pageSize=100');
			req.flush({ items: [buildImportLayout({ id: 'nubank' })], total: 1 });

			expect(layouts()?.map((l) => l.id)).toEqual(['nubank']);
		});

		it('should go through every page', () => {
			const layouts = run();
			const first = Array.from({ length: 100 }, (_, i) => buildImportLayout({ id: `l${i}` }));

			expectPage(1).flush({ items: first, total: 101 });
			expectPage(2).flush({ items: [buildImportLayout({ id: 'last' })], total: 101 });

			expect(layouts()).toHaveLength(101);
			expect(layouts()?.at(-1)?.id).toBe('last');
		});
	});

	it('create should POST the layout and return the created one', () => {
		const created = buildImportLayout({ ...input, id: 'novo' });
		let response: unknown;
		service.create(input).subscribe((value) => (response = value));

		const req = httpTesting.expectOne(baseUrl);
		expect(req.request.method).toBe('POST');
		expect(req.request.body).toEqual(input);
		req.flush(created, { status: 201, statusText: 'Created' });
		expect(response).toEqual(created);
	});

	it('update should PUT the layout to its id', () => {
		const updated = buildImportLayout({ ...input, id: 'nubank' });
		let response: unknown;
		service.update('nubank', input).subscribe((value) => (response = value));

		const req = httpTesting.expectOne(`${baseUrl}/nubank`);
		expect(req.request.method).toBe('PUT');
		expect(req.request.body).toEqual(input);
		req.flush(updated);
		expect(response).toEqual(updated);
	});

	it('delete should DELETE the layout', () => {
		service.delete('nubank').subscribe();

		const req = httpTesting.expectOne(`${baseUrl}/nubank`);
		expect(req.request.method).toBe('DELETE');
		req.flush(null, { status: 204, statusText: 'No Content' });
	});
});
