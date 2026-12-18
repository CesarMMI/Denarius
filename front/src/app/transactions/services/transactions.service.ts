import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Sort } from '@angular/material/sort';
import { DateUtils } from '../../shared/date/utils/date-utils';
import { Observable } from 'rxjs';
import { PagedList, PageRequest } from '../../shared/paging/paged-list';
import { Transaction, TransactionInput } from '../types/transaction';
import { TransactionFilters } from '../types/transaction-filters';

@Injectable({
	providedIn: 'root',
})
export class TransactionsService {
	private readonly httpClient = inject(HttpClient);

	/** A page of the list, sorted by the API field in `sort.active`. */
	list(filters: TransactionFilters = {}, sort?: Sort, page?: PageRequest): Observable<PagedList<Transaction>> {
		let params = new HttpParams();
		if (filters.description) params = params.set('description', filters.description);
		if (filters.type) params = params.set('type', filters.type);
		if (filters.categoryId) params = params.set('categoryId', filters.categoryId);
		if (filters.accountId) params = params.set('accountId', filters.accountId);
		if (filters.month) params = params.set('dateRef', DateUtils.toDateKey(filters.month));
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
}
