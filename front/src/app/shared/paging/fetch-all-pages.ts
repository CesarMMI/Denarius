import { HttpClient, HttpParams } from '@angular/common/http';
import { forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { MAX_PAGE_SIZE, PagedList, withoutRepeats } from './paged-list';

/**
 * Every item of a paginated list, as `back/docs/api.md` tells a consumer that needs them all: pages of 100 up to the
 * total. The first page gives the total, and the remaining ones are asked for at once. A failure of any page fails the
 * whole list, never giving part of it.
 */
export function fetchAllPages<T>(http: HttpClient, url: string, params = new HttpParams()): Observable<T[]> {
	return allPages<T>(http, url, params).pipe(map((pages) => pages.flatMap((page) => page.items)));
}

/**
 * The same pages, without repeats, for an action on the whole list. `whole` says nothing was left out: as many items as
 * the total, which every page agreed on. A list that changes between two pages may shift a row past both of them.
 */
export function fetchWholeList<T extends { id: string }>(
	http: HttpClient,
	url: string,
	params = new HttpParams(),
): Observable<{ items: T[]; whole: boolean }> {
	return allPages<T>(http, url, params).pipe(
		map((pages) => {
			const all = pages.flatMap((page) => page.items);
			const items = withoutRepeats<T>([], all);
			const { total } = pages[0];
			return { items, whole: items.length >= total && pages.every((page) => page.total === total) };
		}),
	);
}

/** Every page of 100 of the list, in order. */
function allPages<T>(http: HttpClient, url: string, params: HttpParams): Observable<PagedList<T>[]> {
	const pageOf = (page: number) =>
		http.get<PagedList<T>>(url, { params: params.set('page', page).set('pageSize', MAX_PAGE_SIZE) });

	return pageOf(1).pipe(
		switchMap((first) => {
			const pages = Math.ceil(first.total / MAX_PAGE_SIZE);
			// `forkJoin([])` completes without a value, so a single page is answered on its own.
			if (pages <= 1) return of([first]);
			const rest = Array.from({ length: pages - 1 }, (_, i) => pageOf(i + 2));
			return forkJoin(rest).pipe(map((others) => [first, ...others]));
		}),
	);
}
