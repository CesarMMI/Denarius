import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Category } from './category';
import { buildCategory } from './category-fixture';
import { CategoryListService } from './category-list.service';

describe('CategoryListService', () => {
	const baseUrl = 'categories';

	let service: CategoryListService;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		service = TestBed.inject(CategoryListService);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	describe('listAll', () => {
		function run() {
			let categories: Category[] | undefined;
			service.listAll().subscribe((value) => (categories = value));
			return () => categories;
		}

		function expectPage(page: number) {
			return httpTesting.expectOne((req) => req.url === baseUrl && req.params.get('page') === String(page));
		}

		it('should ask for every category by name, in a single page of 100 when it holds them all', () => {
			const categories = run();

			const req = expectPage(1);
			expect(req.request.params.toString()).toBe('orderBy=name&asc=true&page=1&pageSize=100');
			req.flush({ items: [buildCategory({ id: 'mercado' })], total: 1 });

			expect(categories()?.map((c) => c.id)).toEqual(['mercado']);
		});

		it('should go through every page', () => {
			const categories = run();
			const first = Array.from({ length: 100 }, (_, i) => buildCategory({ id: `c${i}` }));

			expectPage(1).flush({ items: first, total: 101 });
			expectPage(2).flush({ items: [buildCategory({ id: 'last' })], total: 101 });

			expect(categories()).toHaveLength(101);
			expect(categories()?.at(-1)?.id).toBe('last');
		});
	});
});
