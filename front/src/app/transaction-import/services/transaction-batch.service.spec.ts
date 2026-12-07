import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TransactionBatchCheckItem, TransactionBatchItem } from '../types/transaction-batch';
import { TransactionBatchService } from './transaction-batch.service';

const MERCADO_ID = '3f2a1c4e-0000-4000-8000-0000000000a1';
const CORRENTE_ID = '7c1d2e3f-0000-4000-8000-0000000000c1';

describe('TransactionBatchService', () => {
	let service: TransactionBatchService;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		service = TestBed.inject(TransactionBatchService);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	it('create should POST the items to the batch endpoint and return how many were created', () => {
		const items: TransactionBatchItem[] = [
			{
				description: 'Padaria',
				date: '2026-11-05T00:00:00.000Z',
				value: -42.9,
				categoryId: MERCADO_ID,
				accountId: CORRENTE_ID,
			},
			{
				description: null,
				date: '2026-11-06T00:00:00.000Z',
				value: 10,
				categoryId: MERCADO_ID,
				accountId: CORRENTE_ID,
			},
		];
		let response: unknown;
		service.create(items).subscribe((value) => (response = value));

		const req = httpTesting.expectOne('transactions/batch');
		expect(req.request.method).toBe('POST');
		expect(req.request.body).toEqual({ items });
		req.flush({ created: 2 }, { status: 201, statusText: 'Created' });
		expect(response).toEqual({ created: 2 });
	});

	it('checkDuplicates should POST the items to the duplicates endpoint and return the matches', () => {
		const items: TransactionBatchCheckItem[] = [
			{ accountId: CORRENTE_ID, date: '2026-11-05T00:00:00.000Z', value: -42.9 },
		];
		const duplicates = { duplicates: [{ index: 0, transactionId: 'abc', description: 'Padaria' }] };
		let response: unknown;
		service.checkDuplicates(items).subscribe((value) => (response = value));

		const req = httpTesting.expectOne('transactions/batch/duplicates');
		expect(req.request.method).toBe('POST');
		expect(req.request.body).toEqual({ items });
		req.flush(duplicates);
		expect(response).toEqual(duplicates);
	});
});
