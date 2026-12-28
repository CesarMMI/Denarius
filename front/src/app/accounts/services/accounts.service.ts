import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Sort } from '@angular/material/sort';
import { DateUtils } from '../../shared/date/utils/date-utils';
import { map, Observable } from 'rxjs';
import { TransactionsChoice } from '../../shared/delete-with-transactions/transactions-choice';
import { PagedList, PageRequest } from '../../shared/paging/paged-list';
import { Account, AccountInput, SavedAccount } from '../../shared/accounts/account';
import { AccountFilters } from '../types/account-filters';

@Injectable({
	providedIn: 'root',
})
export class AccountsService {
	private readonly httpClient = inject(HttpClient);

	/** A page of the list, sorted by the API field in `sort.active`. */
	list(filters: AccountFilters = {}, sort?: Sort, page?: PageRequest): Observable<PagedList<Account>> {
		let params = new HttpParams();
		if (filters.name) params = params.set('name', filters.name);
		if (typeof filters.withTransaction === 'boolean') params = params.set('withTransaction', filters.withTransaction);
		if (filters.balanceSign) params = params.set('balanceSign', filters.balanceSign);
		if (filters.month) params = params.set('dateRef', DateUtils.toApiDate(filters.month));
		if (sort?.direction) params = params.set('orderBy', sort.active).set('asc', sort.direction === 'asc');
		if (page) params = params.set('page', page.page).set('pageSize', page.pageSize);
		return this.httpClient.get<PagedList<Account>>('accounts', { params });
	}

	create(account: AccountInput) {
		return this.httpClient.post<SavedAccount>('accounts', account);
	}

	update(id: string, account: AccountInput) {
		return this.httpClient.put<SavedAccount>(`accounts/${id}`, account);
	}

	/** The API refuses to delete an account with transactions without the `choice` of what to do with them. */
	delete(id: string, choice?: TransactionsChoice) {
		return this.httpClient.delete<void>(`accounts/${id}`, { params: { ...choice } });
	}

	/** How many transactions the account has, of every month: the total of the list, asking for a single one. */
	countTransactions(id: string): Observable<number> {
		const params = new HttpParams().set('accountId', id).set('page', 1).set('pageSize', 1);
		return this.httpClient.get<PagedList<unknown>>('transactions', { params }).pipe(map(({ total }) => total));
	}
}
