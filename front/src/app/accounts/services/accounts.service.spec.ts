import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { buildAccount } from '../../shared/accounts/account-fixture';
import { TransactionsChoice } from '../../shared/delete-with-transactions/transactions-choice';
import { AccountsService } from './accounts.service';

describe('AccountsService', () => {
	const baseUrl = 'accounts';

	let service: AccountsService;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		service = TestBed.inject(AccountsService);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	describe('list', () => {
		/** Asks for a page of the list and returns the request the service sent. */
		function ask(...args: Parameters<AccountsService['list']>) {
			service.list(...args).subscribe();
			return httpTesting.expectOne((req) => req.method === 'GET' && req.url === baseUrl);
		}

		it('should GET the accounts endpoint without params by default', () => {
			const req = ask();
			expect(req.request.params.keys()).toEqual([]);
			req.flush({ items: [], total: 0 });
		});

		it('should answer with the page the API sent', () => {
			const account = buildAccount();
			let response: unknown;
			service.list().subscribe((value) => (response = value));

			httpTesting.expectOne(baseUrl).flush({ items: [account], total: 61 });

			expect(response).toEqual({ items: [account], total: 61 });
		});

		it('should skip empty filters', () => {
			const req = ask({ name: '', withTransaction: '', balanceSign: '', month: null });
			expect(req.request.params.keys()).toEqual([]);
			req.flush({ items: [], total: 0 });
		});

		it.each([true, false])('should send withTransaction=%s', (withTransaction) => {
			const req = ask({ withTransaction });
			expect(req.request.params.get('withTransaction')).toBe(String(withTransaction));
			req.flush({ items: [], total: 0 });
		});

		it.each(['positive', 'negative', 'zero'] as const)('should send balanceSign=%s', (balanceSign) => {
			const req = ask({ balanceSign });
			expect(req.request.params.get('balanceSign')).toBe(balanceSign);
			req.flush({ items: [], total: 0 });
		});

		it.each(['name', 'balance', 'monthBalance', 'currentBalance'])('should send the sort by %s', (active) => {
			const req = ask({}, { active, direction: 'desc' });
			expect(req.request.params.toString()).toBe(`orderBy=${active}&asc=false`);
			req.flush({ items: [], total: 0 });
		});

		it('should send every filter together, with the first day of the month as dateRef', () => {
			const req = ask(
				{ name: 'corr', withTransaction: true, balanceSign: 'negative', month: new Date(2026, 8, 1) },
				{ active: 'name', direction: 'asc' },
			);
			expect(req.request.params.toString()).toBe(
				'name=corr&withTransaction=true&balanceSign=negative&dateRef=2026-09-01&orderBy=name&asc=true',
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
		expect(req.request.params.keys()).toEqual([]);
		req.flush(null, { status: 204, statusText: 'No Content' });
		expect(completed).toBe(true);
	});

	it.each<[TransactionsChoice, string]>([
		[{ deleteTransactions: true }, 'deleteTransactions=true'],
		[{ moveTransactionsTo: 'other' }, 'moveTransactionsTo=other'],
	])('delete should tell what to do with the transactions: %o (FR-034)', (choice, params) => {
		service.delete('one', choice).subscribe();

		const req = httpTesting.expectOne((request) => request.url === `${baseUrl}/one`);
		expect(req.request.method).toBe('DELETE');
		expect(req.request.params.toString()).toBe(params);
		req.flush(null, { status: 204, statusText: 'No Content' });
	});

	it('countTransactions should read the total of the account, of every month, without its transactions (FR-028, SC-015)', () => {
		let count: number | undefined;
		service.countTransactions('one').subscribe((value) => (count = value));

		const req = httpTesting.expectOne((request) => request.url === 'transactions');
		expect(req.request.method).toBe('GET');
		expect(req.request.params.toString()).toBe('accountId=one&page=1&pageSize=1');
		req.flush({ items: [{ id: 't1' }], total: 1234 });
		expect(count).toBe(1234);
	});
});
