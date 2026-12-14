import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { fetchAllPages } from '../../shared/paging/fetch-all-pages';
import { PageRequest } from '../../shared/paging/paged-list';
import { ImportLayout, ImportLayoutInput } from '../types/import-layout';

const URL = 'imports/layouts';

@Injectable({
	providedIn: 'root',
})
export class ImportLayoutsService {
	private readonly httpClient = inject(HttpClient);

	/** A request for an `httpResource` of a page of the list; the API orders it by name. */
	list(page?: PageRequest) {
		let params = new HttpParams();
		if (page) params = params.set('page', page.page).set('pageSize', page.pageSize);
		return { url: URL, params };
	}

	/** Every layout, going through the pages of the list. */
	listAll() {
		return fetchAllPages<ImportLayout>(this.httpClient, URL);
	}

	create(layout: ImportLayoutInput) {
		return this.httpClient.post<ImportLayout>(URL, layout);
	}

	update(id: string, layout: ImportLayoutInput) {
		return this.httpClient.put<ImportLayout>(`${URL}/${id}`, layout);
	}

	delete(id: string) {
		return this.httpClient.delete<void>(`${URL}/${id}`);
	}
}
