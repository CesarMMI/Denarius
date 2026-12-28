import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Sort } from '@angular/material/sort';
import { DateUtils } from '../../shared/date/utils/date-utils';
import { map, Observable } from 'rxjs';
import { TransactionsChoice } from '../../shared/delete-with-transactions/transactions-choice';
import { PagedList, PageRequest } from '../../shared/paging/paged-list';
import { Category, CategoryInput, SavedCategory } from '../../shared/categories/category';
import { CategoryFilters } from '../types/category-filters';

@Injectable({
	providedIn: 'root',
})
export class CategoriesService {
	private readonly httpClient = inject(HttpClient);

	/** A page of the list, sorted by the API field in `sort.active`. */
	list(filters: CategoryFilters = {}, sort?: Sort, page?: PageRequest): Observable<PagedList<Category>> {
		let params = new HttpParams();
		if (filters.name) params = params.set('name', filters.name);
		if (typeof filters.withTransaction === 'boolean') params = params.set('withTransaction', filters.withTransaction);
		if (filters.month) params = params.set('dateRef', DateUtils.toApiDate(filters.month));
		if (sort?.direction) params = params.set('orderBy', sort.active).set('asc', sort.direction === 'asc');
		if (page) params = params.set('page', page.page).set('pageSize', page.pageSize);
		return this.httpClient.get<PagedList<Category>>('categories', { params });
	}

	create(category: CategoryInput) {
		return this.httpClient.post<SavedCategory>('categories', category);
	}

	update(id: string, category: CategoryInput) {
		return this.httpClient.put<SavedCategory>(`categories/${id}`, category);
	}

	/** The API refuses to delete a category with transactions without the `choice` of what to do with them. */
	delete(id: string, choice?: TransactionsChoice) {
		return this.httpClient.delete<void>(`categories/${id}`, { params: { ...choice } });
	}

	/** How many transactions the category has, of every month: the total of the list, asking for a single one. */
	countTransactions(id: string): Observable<number> {
		const params = new HttpParams().set('categoryId', id).set('page', 1).set('pageSize', 1);
		return this.httpClient.get<PagedList<unknown>>('transactions', { params }).pipe(map(({ total }) => total));
	}
}
