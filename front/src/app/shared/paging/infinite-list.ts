import { DestroyRef, effect, inject, Signal, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { filter, forkJoin, Observable, Subscription } from 'rxjs';
import { LateChanges } from '../late-changes/late-changes';
import { BATCH_SIZE, MAX_PAGE_SIZE, PagedList, PageRequest, withoutRepeats } from './paged-list';

export interface InfiniteListOptions<T extends { id: string }, Q> {
	/** Reads the filters and the sort: when it changes, the list starts over with the first batch. */
	query: () => Q;
	/** One page of the list for a query, as the service of the feature asks for it. */
	fetch: (query: Q, request: PageRequest) => Observable<PagedList<T>>;
	/**
	 * Tells the items that are loaded, after every answer the list takes: the first batch, each next one and a reload.
	 * `whole` says they are all of the list: as many as the total, which every answer that brought them agreed on.
	 */
	onLoaded?: (items: readonly T[], whole: boolean) => void;
}

/** A list read in batches as the user scrolls. */
export interface InfiniteList<T, Q> {
	/** The loaded items, in the order of the API and without repeats. */
	readonly items: Signal<T[]>;
	/** The total of the last answer, kept while a batch or a reload loads; 0 on the first load and after a failure. */
	readonly total: Signal<number>;
	/** The query of the items: it changes when the first batch of a new one is asked for. */
	readonly query: Signal<Q>;
	/** The first batch of a query is loading. */
	readonly firstLoading: Signal<boolean>;
	/** The first batch, or a reload, failed. */
	readonly error: Signal<boolean>;
	/** A batch after the first is loading. */
	readonly loadingMore: Signal<boolean>;
	/** A batch after the first failed; the items stay. */
	readonly moreError: Signal<boolean>;
	/** A reload is loading; the items stay until it lands. */
	readonly reloading: Signal<boolean>;
	/** There is nothing more to load. */
	readonly done: Signal<boolean>;
	/** Asks for the next batch; does nothing while anything loads, after a failure or at the end. */
	loadMore(): void;
	/** Asks again for the batch that failed. */
	retryMore(): void;
	/**
	 * Brings again at least the items that are loaded (a first load when there are none). Once the page is left, asks
	 * for nothing and hands the reload to the page that is open (`LateChanges`).
	 */
	reload(): void;
}

/**
 * A list in batches of 50 for the page of a feature. Whatever is asked for, one question at a time is in flight: a
 * change of `query`, a reload or a next batch cancels the one before it, so a late answer never lands. Takes `page` and
 * `pageSize` out of the address, as the list has no pages. Must be called in an injection context.
 */
export function infiniteList<T extends { id: string }, Q>(options: InfiniteListOptions<T, Q>): InfiniteList<T, Q> {
	const route = inject(ActivatedRoute);
	const router = inject(Router);
	const destroyRef = inject(DestroyRef);
	const lateChanges = inject(LateChanges);

	const items = signal<T[]>([]);
	const total = signal(0);
	const query = signal<Q>(untracked(options.query));
	const firstLoading = signal(true);
	const error = signal(false);
	const loadingMore = signal(false);
	const moreError = signal(false);
	const reloading = signal(false);
	const done = signal(false);

	let running: Subscription | undefined;
	/** The page of 50 that comes next. */
	let nextPage = 2;
	/** The total of the first answer behind the items, and whether all the ones after it brought the same. */
	let firstTotal = 0;
	let sameTotal = true;

	destroyRef.onDestroy(() => running?.unsubscribe());

	effect(() => {
		const current = options.query();
		untracked(() => {
			query.set(current);
			firstLoad();
		});
	});

	route.queryParamMap
		.pipe(
			filter((params) => params.has('page') || params.has('pageSize')),
			takeUntilDestroyed(),
		)
		.subscribe(() =>
			router.navigate([], {
				relativeTo: route,
				queryParams: { page: null, pageSize: null },
				queryParamsHandling: 'merge',
				replaceUrl: true,
			}),
		);

	/** The batch is the end of the list when it came short or the items reached the total. */
	function isDone(batch: number, size: number, answerTotal: number) {
		return batch < size || items().length >= answerTotal;
	}

	function tellLoaded() {
		options.onLoaded?.(items(), sameTotal && items().length >= total());
	}

	function firstLoad() {
		running?.unsubscribe();
		items.set([]);
		total.set(0);
		firstLoading.set(true);
		error.set(false);
		loadingMore.set(false);
		moreError.set(false);
		reloading.set(false);
		done.set(false);
		running = options.fetch(query(), { page: 1, pageSize: BATCH_SIZE }).subscribe({
			next: (answer) => {
				items.set(withoutRepeats([], answer.items));
				total.set(answer.total);
				firstTotal = answer.total;
				sameTotal = true;
				nextPage = 2;
				done.set(isDone(answer.items.length, BATCH_SIZE, answer.total));
				firstLoading.set(false);
				tellLoaded();
			},
			error: () => {
				firstLoading.set(false);
				error.set(true);
			},
		});
	}

	function requestMore() {
		running?.unsubscribe();
		loadingMore.set(true);
		moreError.set(false);
		const page = nextPage;
		running = options.fetch(query(), { page, pageSize: BATCH_SIZE }).subscribe({
			next: (answer) => {
				items.update((current) => withoutRepeats(current, answer.items));
				total.set(answer.total);
				sameTotal &&= answer.total === firstTotal;
				nextPage = page + 1;
				done.set(isDone(answer.items.length, BATCH_SIZE, answer.total));
				loadingMore.set(false);
				tellLoaded();
			},
			error: () => {
				loadingMore.set(false);
				moreError.set(true);
			},
		});
	}

	function reload() {
		if (destroyRef.destroyed) return lateChanges.notify();
		const loaded = items().length;
		if (!loaded) return firstLoad();

		running?.unsubscribe();
		reloading.set(true);
		error.set(false);
		moreError.set(false);
		loadingMore.set(false);
		// Pages of 100 cover the loaded batches of 50 in half the questions, and 100 is a multiple of 50.
		const pages = Math.ceil(loaded / MAX_PAGE_SIZE);
		const asks = Array.from({ length: pages }, (_, i) =>
			options.fetch(query(), { page: i + 1, pageSize: MAX_PAGE_SIZE }),
		);
		running = forkJoin(asks).subscribe({
			next: (answers) => {
				const lastAnswer = answers[answers.length - 1];
				const reloaded = answers.reduce<T[]>((all, answer) => withoutRepeats(all, answer.items), []);
				items.set(reloaded);
				total.set(lastAnswer.total);
				firstTotal = lastAnswer.total;
				sameTotal = answers.every((answer) => answer.total === firstTotal);
				nextPage = pages * (MAX_PAGE_SIZE / BATCH_SIZE) + 1;
				done.set(isDone(lastAnswer.items.length, MAX_PAGE_SIZE, lastAnswer.total));
				reloading.set(false);
				tellLoaded();
			},
			error: () => {
				items.set([]);
				total.set(0);
				reloading.set(false);
				error.set(true);
			},
		});
	}

	return {
		items,
		total,
		query,
		firstLoading,
		error,
		loadingMore,
		moreError,
		reloading,
		done,
		loadMore: () => {
			if (firstLoading() || error() || loadingMore() || moreError() || reloading() || done()) return;
			requestMore();
		},
		retryMore: () => {
			if (moreError() && !loadingMore() && !reloading()) requestMore();
		},
		reload,
	};
}
