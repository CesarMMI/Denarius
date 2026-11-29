import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Account } from './account';
import { buildAccount } from './account-fixture';
import { AccountListService } from './account-list.service';

describe('AccountListService', () => {
	const baseUrl = 'accounts';

	let service: AccountListService;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		service = TestBed.inject(AccountListService);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	describe('listAll', () => {
		function run() {
			let accounts: Account[] | undefined;
			service.listAll().subscribe((value) => (accounts = value));
			return () => accounts;
		}

		function expectPage(page: number) {
			return httpTesting.expectOne((req) => req.url === baseUrl && req.params.get('page') === String(page));
		}

		it('should ask for every account by name, in a single page of 100 when it holds them all', () => {
			const accounts = run();

			const req = expectPage(1);
			expect(req.request.params.toString()).toBe('orderBy=name&asc=true&page=1&pageSize=100');
			req.flush({ items: [buildAccount({ id: 'carteira' })], total: 1 });

			expect(accounts()?.map((a) => a.id)).toEqual(['carteira']);
		});

		it('should go through every page', () => {
			const accounts = run();
			const first = Array.from({ length: 100 }, (_, i) => buildAccount({ id: `a${i}` }));

			expectPage(1).flush({ items: first, total: 101 });
			expectPage(2).flush({ items: [buildAccount({ id: 'last' })], total: 101 });

			expect(accounts()).toHaveLength(101);
			expect(accounts()?.at(-1)?.id).toBe('last');
		});
	});
});
