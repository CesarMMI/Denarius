import { effect, inject, linkedSignal, Resource, Signal, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { PageEvent } from '@angular/material/paginator';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { map } from 'rxjs';
import { shallowEqual } from '../shallow-equal/shallow-equal';
import { DEFAULT_PAGE_SIZE, MAX_PAGE, PAGE_SIZES, PagedList, PageRequest } from './paged-list';

export interface UrlPaging {
	/** The page to ask the API for; it only notifies when the page or the size change. */
	readonly request: Signal<PageRequest>;
	/** The total of the last list that arrived, kept while another page loads; 0 before any and after a failure. */
	readonly total: Signal<number>;
	/** Takes the paginator's event. */
	change(event: PageEvent): void;
	/** Follows the list asked with `request`: keeps its total and goes to the last page when the one in use is past it. */
	watch(list: Resource<PagedList<unknown> | undefined>): void;
}

/**
 * The page and the size of a list, kept in the address as `page` and `pageSize` (left out when they are the defaults)
 * without new history entries. `resetOn` reads the filters and the sort: when it changes, the list goes back to the
 * first page, in the same update, so the list is asked for once. Create the signals `resetOn` reads with their initial
 * values first, or their first change resets the page of the address. Must be called in an injection context.
 */
export function urlPaging(resetOn: () => unknown): UrlPaging {
	const route = inject(ActivatedRoute);
	const router = inject(Router);

	const fromAddress = toSignal(route.queryParamMap.pipe(map(read)), {
		initialValue: read(route.snapshot.queryParamMap),
		equal: shallowEqual,
	});

	const request = linkedSignal<{ reset: unknown; address: PageRequest }, PageRequest>({
		source: () => ({ reset: resetOn(), address: fromAddress() }),
		computation: (source, previous) => {
			// A new address (a link to the same page, for example) says the page; otherwise the filters or the sort changed.
			// Should both change in the same update, the address wins.
			if (!previous || previous.source.address !== source.address) return source.address;
			return { page: 1, pageSize: previous.value.pageSize };
		},
		equal: shallowEqual,
	});
	const total = signal(0);
	let lastAsked: string | null = null;

	effect(() => {
		const { page, pageSize } = request();
		const current = untracked(() => route.snapshot.queryParamMap);
		const wanted = {
			page: page === 1 ? null : String(page),
			pageSize: pageSize === DEFAULT_PAGE_SIZE ? null : String(pageSize),
		};
		// Compared with the last address asked for, which may still be on its way, so going back before it lands is kept.
		const key = `${wanted.page}|${wanted.pageSize}`;
		if (key === (lastAsked ?? `${current.get('page')}|${current.get('pageSize')}`)) return;
		lastAsked = key;
		router.navigate([], { relativeTo: route, queryParams: wanted, queryParamsHandling: 'merge', replaceUrl: true });
	});

	return {
		request,
		total,
		change: ({ pageIndex, pageSize }) => request.set({ page: pageIndex + 1, pageSize }),
		watch: (list) => {
			effect(() => {
				// `value()` throws in error, and is undefined while a new request loads: only an answer decides.
				if (list.hasValue()) {
					const answer = list.value()!;
					total.set(answer.total);
					if (!answer.items.length && answer.total > 0) {
						const { pageSize } = untracked(request);
						request.set({ page: Math.ceil(answer.total / pageSize), pageSize });
					}
				} else if (list.status() === 'error') total.set(0);
			});
		},
	};
}

/** The page and the size of the address, each replaced by its default when invalid. */
function read(params: ParamMap): PageRequest {
	const page = integer(params.get('page'));
	const pageSize = integer(params.get('pageSize'));
	return {
		page: page !== null && page >= 1 && page <= MAX_PAGE ? page : 1,
		pageSize: pageSize !== null && (PAGE_SIZES as readonly number[]).includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
	};
}

function integer(value: string | null) {
	return value !== null && /^\d+$/.test(value) ? Number(value) : null;
}
