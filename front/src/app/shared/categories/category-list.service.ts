import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { fetchAllPages } from '../paging/fetch-all-pages';
import { Category } from './category';

@Injectable({
	providedIn: 'root',
})
export class CategoryListService {
	private readonly httpClient = inject(HttpClient);

	/** Every category, by name, going through the pages of the list. */
	listAll() {
		return fetchAllPages<Category>(
			this.httpClient,
			'categories',
			new HttpParams().set('orderBy', 'name').set('asc', true),
		);
	}
}
