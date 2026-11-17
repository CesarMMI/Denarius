import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { buildAccount } from '../testing/account-fixture';
import { Account } from '../types/account';
import { AccountsService } from './accounts.service';

describe('AccountsService', () => {
	const baseUrl = `${environment.apiUrl}/accounts`;

	let service: AccountsService;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		service = TestBed.inject(AccountsService);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	describe('list', () => {
		it('should target the accounts endpoint without params by default', () => {
			const { url, params } = service.list();
			expect(url).toBe(baseUrl);
			expect(params.keys()).toEqual([]);
		});

		it('should skip empty filters', () => {
			expect(service.list({ name: '', withTransaction: '', balanceSign: '', month: null }).params.keys()).toEqual([]);
		});

		it.each([true, false])('should send withTransaction=%s', (withTransaction) => {
			expect(service.list({ withTransaction }).params.get('withTransaction')).toBe(String(withTransaction));
		});

		it.each(['positive', 'negative', 'zero'] as const)('should send balanceSign=%s', (balanceSign) => {
			expect(service.list({ balanceSign }).params.get('balanceSign')).toBe(balanceSign);
		});

		it.each(['name', 'balance', 'monthBalance', 'currentBalance'])('should send the sort by %s', (active) => {
			expect(service.list({}, { active, direction: 'desc' }).params.toString()).toBe(`orderBy=${active}&asc=false`);
		});

		it('should send every filter together, with the first day of the month as dateRef', () => {
			const { params } = service.list(
				{ name: 'corr', withTransaction: true, balanceSign: 'negative', month: new Date(2026, 8, 1) },
				{ active: 'name', direction: 'asc' },
			);
			expect(params.toString()).toBe(
				'name=corr&withTransaction=true&balanceSign=negative&dateRef=2026-09-01&orderBy=name&asc=true',
			);
		});

		it('should ask for the page and its size', () => {
			expect(service.list({}, { active: 'name', direction: 'asc' }, { page: 3, pageSize: 25 }).params.toString()).toBe(
				'orderBy=name&asc=true&page=3&pageSize=25',
			);
		});
	});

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

	it('create should POST name and color', () => {
		const account = buildAccount();
		let response: unknown;
		service.create({ name: account.name, color: account.color }).subscribe((value) => (response = value));

		const req = httpTesting.expectOne(baseUrl);
		expect(req.request.method).toBe('POST');
		expect(req.request.body).toEqual({ name: account.name, color: account.color });
		req.flush(account, { status: 201, statusText: 'Created' });
		expect(response).toEqual(account);
	});

	it('update should PUT name and color to the account', () => {
		const account = buildAccount({ name: 'Carteira' });
		let response: unknown;
		service.update(account.id, { name: 'Carteira', color: account.color }).subscribe((value) => (response = value));

		const req = httpTesting.expectOne(`${baseUrl}/${account.id}`);
		expect(req.request.method).toBe('PUT');
		expect(req.request.body).toEqual({ name: 'Carteira', color: account.color });
		req.flush(account);
		expect(response).toEqual(account);
	});

	it('delete should DELETE the account', () => {
		const account = buildAccount();
		let completed = false;
		service.delete(account.id).subscribe({ complete: () => (completed = true) });

		const req = httpTesting.expectOne(`${baseUrl}/${account.id}`);
		expect(req.request.method).toBe('DELETE');
		req.flush(null, { status: 204, statusText: 'No Content' });
		expect(completed).toBe(true);
	});
});
