import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Sort } from '@angular/material/sort';
import { environment } from '../../../environments/environment';
import { DateUtils } from '../../shared/date-utils/date-utils';
import { fetchAllPages } from '../../shared/paging/fetch-all-pages';
import { PageRequest } from '../../shared/paging/paged-list';
import { Account, AccountInput } from '../types/account';
import { AccountFilters } from '../types/account-filters';

@Injectable({
	providedIn: 'root',
})
export class AccountsService {
	private readonly httpClient = inject(HttpClient);
	private readonly baseUrl = `${environment.apiUrl}/accounts`;

	/** A request for an `httpResource` of a page of the list, sorted by the API field in `sort.active`. */
	list(filters: AccountFilters = {}, sort?: Sort, page?: PageRequest) {
		let params = new HttpParams();
		if (filters.name) params = params.set('name', filters.name);
		if (typeof filters.withTransaction === 'boolean') params = params.set('withTransaction', filters.withTransaction);
		if (filters.balanceSign) params = params.set('balanceSign', filters.balanceSign);
		if (filters.month) params = params.set('dateRef', DateUtils.toDateKey(filters.month));
		if (sort?.direction) params = params.set('orderBy', sort.active).set('asc', sort.direction === 'asc');
		if (page) params = params.set('page', page.page).set('pageSize', page.pageSize);
		return { url: this.baseUrl, params };
	}

	/** Every account, by name, going through the pages of the list. */
	listAll() {
		return fetchAllPages<Account>(
			this.httpClient,
			this.baseUrl,
			new HttpParams().set('orderBy', 'name').set('asc', true),
		);
	}

	create(account: AccountInput) {
		return this.httpClient.post<Account>(this.baseUrl, account);
	}

	update(id: string, account: AccountInput) {
		return this.httpClient.put<Account>(`${this.baseUrl}/${id}`, account);
	}

	delete(id: string) {
		return this.httpClient.delete<void>(`${this.baseUrl}/${id}`);
	}
}
