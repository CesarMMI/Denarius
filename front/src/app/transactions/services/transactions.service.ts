import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Sort } from '@angular/material/sort';
import { DateUtils } from '../../shared/date/utils/date-utils';
import { Observable } from 'rxjs';
import { fetchWholeList } from '../../shared/paging/fetch-all-pages';
import { PagedList, PageRequest } from '../../shared/paging/paged-list';
import { Transaction, TransactionInput } from '../types/transaction';
import { DeleteTransactionBatchInput, TransactionBatchDeleteOutput } from '../types/transaction-batch-delete';
import { TransactionFilters } from '../types/transaction-filters';

@Injectable({
	providedIn: 'root',
})
export class TransactionsService {
	private readonly httpClient = inject(HttpClient);

	/** A page of the list, sorted by the API field in `sort.active`. */
	list(filters: TransactionFilters = {}, sort?: Sort, page?: PageRequest): Observable<PagedList<Transaction>> {
		let params = this.filterParams(filters);
		if (sort?.direction) params = params.set('orderBy', sort.active).set('asc', sort.direction === 'asc');
		if (page) params = params.set('page', page.page).set('pageSize', page.pageSize);
		return this.httpClient.get<PagedList<Transaction>>('transactions', { params });
	}

	create(transaction: TransactionInput) {
		return this.httpClient.post<Transaction>('transactions', transaction);
	}

	update(id: string, transaction: TransactionInput) {
		return this.httpClient.put<Transaction>(`transactions/${id}`, transaction);
	}

	delete(id: string) {
		return this.httpClient.delete<void>(`transactions/${id}`);
	}

	/** Deletes the group in a single request, all or nothing. */
	deleteMany(ids: string[]): Observable<TransactionBatchDeleteOutput> {
		return this.httpClient.post<TransactionBatchDeleteOutput>('transactions/batch/delete', {
			ids,
		} satisfies DeleteTransactionBatchInput);
	}

	/** Every transaction that matches the filters; `whole` says nothing was left out (see `fetchWholeList`). */
	listWhole(filters: TransactionFilters): Observable<{ items: Transaction[]; whole: boolean }> {
		return fetchWholeList<Transaction>(this.httpClient, 'transactions', this.filterParams(filters));
	}

	private filterParams(filters: TransactionFilters): HttpParams {
		let params = new HttpParams();
		if (filters.description) params = params.set('description', filters.description);
		if (filters.type) params = params.set('type', filters.type);
		if (filters.categoryId) params = params.set('categoryId', filters.categoryId);
		if (filters.accountId) params = params.set('accountId', filters.accountId);
		if (filters.month) params = params.set('dateRef', DateUtils.toDateKey(filters.month));
		return params;
	}
}
