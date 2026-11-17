import { HttpClient, HttpParams } from '@angular/common/http';
import { forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { MAX_PAGE_SIZE, PagedList } from './paged-list';

/**
 * Every item of a paginated list, as `back/docs/api.md` tells a consumer that needs them all: pages of 100 up to the
 * total. The first page gives the total, and the remaining ones are asked for at once. A failure of any page fails the
 * whole list, never giving part of it.
 */
export function fetchAllPages<T>(http: HttpClient, url: string, params = new HttpParams()): Observable<T[]> {
	const pageOf = (page: number) =>
		http.get<PagedList<T>>(url, { params: params.set('page', page).set('pageSize', MAX_PAGE_SIZE) });

	return pageOf(1).pipe(
		switchMap(({ items, total }) => {
			const pages = Math.ceil(total / MAX_PAGE_SIZE);
			// `forkJoin([])` completes without a value, so a single page is answered on its own.
			if (pages <= 1) return of(items);
			const rest = Array.from({ length: pages - 1 }, (_, i) => pageOf(i + 2));
			return forkJoin(rest).pipe(map((others) => items.concat(...others.map((other) => other.items))));
		}),
	);
}
