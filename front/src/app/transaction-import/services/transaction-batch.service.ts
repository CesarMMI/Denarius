import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
	TransactionBatchCheckItem,
	TransactionBatchCheckRequest,
	TransactionBatchDuplicates,
	TransactionBatchItem,
	TransactionBatchRequest,
	TransactionBatchResult,
} from '../types/transaction-batch';

@Injectable({
	providedIn: 'root',
})
export class TransactionBatchService {
	private readonly httpClient = inject(HttpClient);

	create(items: TransactionBatchItem[]) {
		return this.httpClient.post<TransactionBatchResult>('transactions/batch', {
			items,
		} satisfies TransactionBatchRequest);
	}

	checkDuplicates(items: TransactionBatchCheckItem[]) {
		return this.httpClient.post<TransactionBatchDuplicates>('transactions/batch/duplicates', {
			items,
		} satisfies TransactionBatchCheckRequest);
	}
}
