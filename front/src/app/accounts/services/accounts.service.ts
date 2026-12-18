import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Sort } from '@angular/material/sort';
import { DateUtils } from '../../shared/date/utils/date-utils';
import { Observable } from 'rxjs';
import { PagedList, PageRequest } from '../../shared/paging/paged-list';
import { Account, AccountInput } from '../../shared/accounts/account';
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
		if (filters.month) params = params.set('dateRef', DateUtils.toDateKey(filters.month));
		if (sort?.direction) params = params.set('orderBy', sort.active).set('asc', sort.direction === 'asc');
		if (page) params = params.set('page', page.page).set('pageSize', page.pageSize);
		return this.httpClient.get<PagedList<Account>>('accounts', { params });
	}

	create(account: AccountInput) {
		return this.httpClient.post<Account>('accounts', account);
	}

	update(id: string, account: AccountInput) {
		return this.httpClient.put<Account>(`accounts/${id}`, account);
	}

	delete(id: string) {
		return this.httpClient.delete<void>(`accounts/${id}`);
	}
}
