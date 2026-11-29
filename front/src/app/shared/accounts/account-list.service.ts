import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { fetchAllPages } from '../paging/fetch-all-pages';
import { Account } from './account';

@Injectable({
	providedIn: 'root',
})
export class AccountListService {
	private readonly httpClient = inject(HttpClient);

	/** Every account, by name, going through the pages of the list. */
	listAll() {
		return fetchAllPages<Account>(this.httpClient, 'accounts', new HttpParams().set('orderBy', 'name').set('asc', true));
	}
}
