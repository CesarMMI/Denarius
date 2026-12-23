import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { buildTransaction } from '../testing/transaction-fixture';
import { TransactionInput } from '../types/transaction';
import { TransactionsService } from './transactions.service';

const MERCADO_ID = '3f2a1c4e-0000-4000-8000-0000000000a1';
const TRANSPORTE_ID = '3f2a1c4e-0000-4000-8000-0000000000a4';
const CORRENTE_ID = '7c1d2e3f-0000-4000-8000-0000000000c1';

describe('TransactionsService', () => {
	const baseUrl = 'transactions';
	const input: TransactionInput = {
		description: 'Feira da semana',
		categoryId: MERCADO_ID,
		accountId: CORRENTE_ID,
		value: -186.42,
		date: '2026-09-24T00:00:00.000Z',
	};

	let service: TransactionsService;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		service = TestBed.inject(TransactionsService);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	describe('list', () => {
		/** Asks for a page of the list and returns the request the service sent. */
		function ask(...args: Parameters<TransactionsService['list']>) {
			service.list(...args).subscribe();
			return httpTesting.expectOne((req) => req.method === 'GET' && req.url === baseUrl);
		}

		it('should GET the transactions endpoint without params by default', () => {
			const req = ask();
			expect(req.request.params.keys()).toEqual([]);
			req.flush({ items: [], total: 0 });
		});

		it('should answer with the page the API sent', () => {
			const transaction = buildTransaction();
			let response: unknown;
			service.list().subscribe((value) => (response = value));

			httpTesting.expectOne(baseUrl).flush({ items: [transaction], total: 61 });

			expect(response).toEqual({ items: [transaction], total: 61 });
		});

		it('should skip empty filters', () => {
			const req = ask({ description: '', type: '', categoryId: '', accountId: '', month: null });
			expect(req.request.params.keys()).toEqual([]);
			req.flush({ items: [], total: 0 });
		});

		it('should send the sort as orderBy and asc', () => {
			let req = ask({}, { active: 'value', direction: 'asc' });
			expect(req.request.params.toString()).toBe('orderBy=value&asc=true');
			req.flush({ items: [], total: 0 });

			req = ask({}, { active: 'date', direction: 'desc' });
			expect(req.request.params.toString()).toBe('orderBy=date&asc=false');
			req.flush({ items: [], total: 0 });
		});

		it.each(['date', 'description', 'categoryName', 'accountName', 'value'])('should send the sort by %s', (active) => {
			const req = ask({}, { active, direction: 'asc' });
			expect(req.request.params.toString()).toBe(`orderBy=${active}&asc=true`);
			req.flush({ items: [], total: 0 });
		});

		it('should leave the order to the API when the sort has no direction', () => {
			const req = ask({}, { active: 'value', direction: '' });
			expect(req.request.params.keys()).toEqual([]);
			req.flush({ items: [], total: 0 });
		});

		it('should send the account filter as accountId', () => {
			const req = ask({ accountId: CORRENTE_ID });
			expect(req.request.params.toString()).toBe(`accountId=${CORRENTE_ID}`);
			req.flush({ items: [], total: 0 });
		});

		it('should send every filter together, with the first day of the month as dateRef', () => {
			const req = ask(
				{
					description: 'uber',
					type: 'out',
					categoryId: TRANSPORTE_ID,
					accountId: CORRENTE_ID,
					month: new Date(2027, 0, 1),
				},
				{ active: 'date', direction: 'desc' },
			);
			expect(req.request.params.toString()).toBe(
				`description=uber&type=out&categoryId=${TRANSPORTE_ID}&accountId=${CORRENTE_ID}&dateRef=2027-01-01&orderBy=date&asc=false`,
			);
			req.flush({ items: [], total: 0 });
		});

		it('should ask for the page and its size', () => {
			const req = ask({}, { active: 'date', direction: 'desc' }, { page: 3, pageSize: 25 });
			expect(req.request.params.toString()).toBe('orderBy=date&asc=false&page=3&pageSize=25');
			req.flush({ items: [], total: 0 });
		});

		it('should fail with the HTTP error when the API refuses', () => {
			let failed = false;
			service.list().subscribe({ error: () => (failed = true) });

			httpTesting.expectOne(baseUrl).flush(null, { status: 500, statusText: 'Server Error' });

			expect(failed).toBe(true);
		});
	});

	it('create should POST the transaction', () => {
		const transaction = buildTransaction();
		let response: unknown;
		service.create(input).subscribe((value) => (response = value));

		const req = httpTesting.expectOne(baseUrl);
		expect(req.request.method).toBe('POST');
		expect(req.request.body).toEqual(input);
		req.flush(transaction, { status: 201, statusText: 'Created' });
		expect(response).toEqual(transaction);
	});

	it('update should PUT the transaction', () => {
		const transaction = buildTransaction();
		let response: unknown;
		service.update(transaction.id, input).subscribe((value) => (response = value));

		const req = httpTesting.expectOne(`${baseUrl}/${transaction.id}`);
		expect(req.request.method).toBe('PUT');
		expect(req.request.body).toEqual(input);
		req.flush(transaction);
		expect(response).toEqual(transaction);
	});

	it('deleteMany should POST the ids in a single request and answer with how many were deleted', () => {
		const ids = ['a', 'b', 'c'];
		let response: unknown;
		service.deleteMany(ids).subscribe((value) => (response = value));

		const req = httpTesting.expectOne(`${baseUrl}/batch/delete`);
		expect(req.request.method).toBe('POST');
		expect(req.request.body).toEqual({ ids });
		req.flush({ deleted: 2 });
		expect(response).toEqual({ deleted: 2 });
	});

	describe('listWhole', () => {
		/** The pending requests of the list, as the params of each one. */
		function asked() {
			return httpTesting.match((req) => req.method === 'GET' && req.url === baseUrl);
		}

		it.each([
			['no filter', {}, ''],
			['empty filters', { description: '', type: '', categoryId: '', accountId: '', month: null }, ''],
			['the description', { description: 'uber' }, 'description=uber&'],
			['the type', { type: 'out' }, 'type=out&'],
			['the category', { categoryId: TRANSPORTE_ID }, `categoryId=${TRANSPORTE_ID}&`],
			['the account', { accountId: CORRENTE_ID }, `accountId=${CORRENTE_ID}&`],
			['the month', { month: new Date(2027, 0, 1) }, 'dateRef=2027-01-01&'],
		] as const)('should ask for pages of 100 with %s', (_, filters, params) => {
			service.listWhole(filters).subscribe();

			const [req] = asked();
			expect(req.request.params.toString()).toBe(`${params}page=1&pageSize=100`);
			req.flush({ items: [], total: 0 });
		});

		it('should read every page with every filter and answer with the whole list', () => {
			const transactions = Array.from({ length: 201 }, (_, i) => buildTransaction({ id: `t${i}` }));
			const filters = {
				description: 'uber',
				type: 'out' as const,
				categoryId: TRANSPORTE_ID,
				accountId: CORRENTE_ID,
				month: new Date(2027, 0, 1),
			};
			const params = `description=uber&type=out&categoryId=${TRANSPORTE_ID}&accountId=${CORRENTE_ID}&dateRef=2027-01-01`;
			let response: unknown;
			service.listWhole(filters).subscribe((value) => (response = value));

			const [first] = asked();
			first.flush({ items: transactions.slice(0, 100), total: 201 });
			const rest = asked();
			expect(rest.map((req) => req.request.params.toString())).toEqual([
				`${params}&page=2&pageSize=100`,
				`${params}&page=3&pageSize=100`,
			]);
			rest[0].flush({ items: transactions.slice(100, 200), total: 201 });
			rest[1].flush({ items: transactions.slice(200), total: 201 });

			expect(response).toEqual({ items: transactions, whole: true });
		});
	});

	it('delete should DELETE the transaction', () => {
		const transaction = buildTransaction();
		let completed = false;
		service.delete(transaction.id).subscribe({ complete: () => (completed = true) });

		const req = httpTesting.expectOne(`${baseUrl}/${transaction.id}`);
		expect(req.request.method).toBe('DELETE');
		req.flush(null, { status: 204, statusText: 'No Content' });
		expect(completed).toBe(true);
	});
});
