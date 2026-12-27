import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, Subject } from 'rxjs';
import { Mock } from 'vitest';
import { LateChanges } from '../late-changes/late-changes';
import { infiniteList } from './infinite-list';
import { PagedList, PageRequest } from './paged-list';

interface Thing {
	id: string;
}

/** A question the list asked, answered by the test. */
interface Call {
	query: string;
	request: PageRequest;
	answer: Subject<PagedList<Thing>>;
}

/** A list of things, reset by its filter, as a page uses it. */
@Component({ template: '' })
class Host {
	readonly filter = signal('a');
	readonly calls: Call[] = [];
	readonly loaded: { items: readonly Thing[]; whole: boolean }[] = [];
	readonly list = infiniteList<Thing, string>({
		query: () => this.filter(),
		fetch: (query, request) => this.ask(query, request),
		onLoaded: (items, whole) => this.loaded.push({ items, whole }),
	});

	private ask(query: string, request: PageRequest): Observable<PagedList<Thing>> {
		const answer = new Subject<PagedList<Thing>>();
		this.calls.push({ query, request, answer });
		return answer;
	}
}

/** `count` things numbered from `from`. */
function things(from: number, count: number): Thing[] {
	return Array.from({ length: count }, (_, i) => ({ id: `t${from + i}` }));
}

function ids(items: readonly Thing[]) {
	return items.map((item) => item.id);
}

describe('infiniteList', () => {
	let router: Router;
	let host: Host;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideRouter([])] });
		router = TestBed.inject(Router);
	});

	async function open(address = '/') {
		await router.navigateByUrl(address);
		host = TestBed.createComponent(Host).componentInstance;
		TestBed.tick();
	}

	/** Lets the effects and the navigations run. */
	async function settle() {
		await new Promise((resolve) => setTimeout(resolve));
		TestBed.tick();
	}

	/** The question the list asked last. */
	function last() {
		return host.calls[host.calls.length - 1];
	}

	function asked() {
		return host.calls.map(({ query, request }) => `${query}:${request.page}x${request.pageSize}`);
	}

	/** Answers a question with `count` things from `from`, out of `total`. */
	function answer(call: Call, from: number, count: number, total: number) {
		call.answer.next({ items: things(from, count), total });
		call.answer.complete();
	}

	/** Opens the list and answers the first batch of a list of `total`. */
	async function openWith(total: number) {
		await open();
		answer(last(), 0, Math.min(50, total), total);
	}

	describe('the first batch', () => {
		it('should ask for the first 50 with the query', async () => {
			await open();

			expect(asked()).toEqual(['a:1x50']);
			expect(host.list.firstLoading()).toBe(true);
			expect(host.list.items()).toEqual([]);
			expect(host.list.total()).toBe(0);
		});

		it('should show the items and the total of the answer', async () => {
			await openWith(120);

			expect(host.list.firstLoading()).toBe(false);
			expect(host.list.items()).toHaveLength(50);
			expect(host.list.total()).toBe(120);
			expect(host.list.done()).toBe(false);
		});

		it('should say the first batch failed, with no items', async () => {
			await open();
			last().answer.error(new Error('down'));

			expect(host.list.error()).toBe(true);
			expect(host.list.firstLoading()).toBe(false);
			expect(host.list.items()).toEqual([]);
			expect(host.list.total()).toBe(0);
		});

		it('should not ask for more while the first batch loads', async () => {
			await open();

			host.list.loadMore();

			expect(host.calls).toHaveLength(1);
		});
	});

	describe('loading more', () => {
		it('should ask for the next batch and add it after the items', async () => {
			await openWith(120);

			host.list.loadMore();

			expect(asked()).toEqual(['a:1x50', 'a:2x50']);
			expect(host.list.loadingMore()).toBe(true);
			answer(last(), 50, 50, 120);
			expect(host.list.loadingMore()).toBe(false);
			expect(ids(host.list.items())).toEqual(ids(things(0, 100)));
		});

		it('should not ask for the same batch again while it loads', async () => {
			await openWith(120);

			host.list.loadMore();
			host.list.loadMore();

			expect(host.calls).toHaveLength(2);
		});

		it('should ask one batch per 50 items, and nothing after the last (SC-005)', async () => {
			await openWith(120);
			host.list.loadMore();
			answer(last(), 50, 50, 120);
			host.list.loadMore();
			answer(last(), 100, 20, 120);

			host.list.loadMore();

			expect(asked()).toEqual(['a:1x50', 'a:2x50', 'a:3x50']);
			expect(host.list.items()).toHaveLength(120);
			expect(host.list.done()).toBe(true);
		});

		it('should finish when a batch comes short', async () => {
			await openWith(30);

			expect(host.list.done()).toBe(true);
			host.list.loadMore();
			expect(host.calls).toHaveLength(1);
		});

		it('should finish when the items reach the total, even with a full batch', async () => {
			await openWith(50);

			expect(host.list.done()).toBe(true);
			host.list.loadMore();
			expect(host.calls).toHaveLength(1);
		});

		it('should not repeat an item that is already loaded (FR-019)', async () => {
			await openWith(120);
			host.list.loadMore();

			// The list changed in another window: the last item of the first batch came down to the second.
			answer(last(), 49, 50, 120);

			expect(ids(host.list.items())).toEqual(ids(things(0, 99)));
		});

		it('should take the total of the last answer', async () => {
			await openWith(120);
			host.list.loadMore();

			answer(last(), 50, 50, 119);

			expect(host.list.total()).toBe(119);
		});
	});

	describe('a failed batch', () => {
		async function failMore() {
			await openWith(120);
			host.list.loadMore();
			last().answer.error(new Error('down'));
		}

		it('should keep the items and say the batch failed', async () => {
			await failMore();

			expect(host.list.moreError()).toBe(true);
			expect(host.list.loadingMore()).toBe(false);
			expect(host.list.error()).toBe(false);
			expect(host.list.items()).toHaveLength(50);
			expect(host.list.total()).toBe(120);
		});

		it('should not ask again until it is retried (FR-016)', async () => {
			await failMore();

			host.list.loadMore();

			expect(host.calls).toHaveLength(2);
		});

		it('should ask for the same batch again on retry, and go on when it arrives', async () => {
			await failMore();

			host.list.retryMore();

			expect(asked()).toEqual(['a:1x50', 'a:2x50', 'a:2x50']);
			expect(host.list.moreError()).toBe(false);
			expect(host.list.loadingMore()).toBe(true);
			answer(last(), 50, 50, 120);
			expect(host.list.items()).toHaveLength(100);
			host.list.loadMore();
			expect(last().request.page).toBe(3);
		});

		it('should do nothing on retry when no batch failed', async () => {
			await openWith(120);

			host.list.retryMore();

			expect(host.calls).toHaveLength(1);
		});
	});

	describe('changing the query', () => {
		it('should ask for the first batch of the new query, in one question (FR-017, SC-006)', async () => {
			await openWith(120);
			host.list.loadMore();
			answer(last(), 50, 50, 120);

			host.filter.set('b');
			TestBed.tick();

			expect(asked().slice(2)).toEqual(['b:1x50']);
			expect(host.list.query()).toBe('b');
			expect(host.list.items()).toEqual([]);
			expect(host.list.firstLoading()).toBe(true);
			expect(host.list.total()).toBe(0);
			expect(host.list.done()).toBe(false);
		});

		it('should drop the answer of the first batch of the old query', async () => {
			await open();
			const old = last();

			host.filter.set('b');
			TestBed.tick();
			expect(old.answer.observed).toBe(false);
			old.answer.next({ items: things(0, 50), total: 120 });
			answer(last(), 100, 5, 5);

			expect(ids(host.list.items())).toEqual(ids(things(100, 5)));
		});

		it('should drop a batch that was loading, and ask for more of the new query', async () => {
			await openWith(120);
			host.list.loadMore();
			const loading = last();

			host.filter.set('b');
			TestBed.tick();
			expect(loading.answer.observed).toBe(false);
			expect(host.list.loadingMore()).toBe(false);
			answer(last(), 100, 50, 120);
			host.list.loadMore();

			expect(asked().slice(2)).toEqual(['b:1x50', 'b:2x50']);
		});

		it('should clear the errors of the old query', async () => {
			await openWith(120);
			host.list.loadMore();
			last().answer.error(new Error('down'));
			expect(host.list.moreError()).toBe(true);

			host.filter.set('b');
			TestBed.tick();

			expect(host.list.moreError()).toBe(false);
			expect(host.list.error()).toBe(false);
		});

		it('should not ask again when the query is set to the same value', async () => {
			await openWith(120);

			host.filter.set('a');
			TestBed.tick();

			expect(host.calls).toHaveLength(1);
		});
	});

	describe('reloading', () => {
		/** 150 items loaded, in three batches, out of 400. */
		async function loaded150() {
			await openWith(400);
			host.list.loadMore();
			answer(last(), 50, 50, 400);
			host.list.loadMore();
			answer(last(), 100, 50, 400);
		}

		it('should ask for the pages of 100 that cover what was loaded, all at once (FR-018, SC-006)', async () => {
			await loaded150();

			host.list.reload();

			expect(asked().slice(3)).toEqual(['a:1x100', 'a:2x100']);
		});

		it('should keep the items and the total to the view until the new ones arrive', async () => {
			await loaded150();

			host.list.reload();

			expect(host.list.reloading()).toBe(true);
			expect(host.list.items()).toHaveLength(150);
			expect(host.list.total()).toBe(400);
			expect(host.list.firstLoading()).toBe(false);
		});

		it('should replace the items with the pages, in order, and tell what came back', async () => {
			await loaded150();
			host.list.reload();

			// The second page arrives first.
			answer(host.calls[4], 100, 100, 399);
			expect(host.list.reloading()).toBe(true);
			expect(host.list.items()).toHaveLength(150);
			answer(host.calls[3], 0, 100, 399);

			expect(host.list.reloading()).toBe(false);
			expect(ids(host.list.items())).toEqual(ids(things(0, 200)));
			expect(host.list.total()).toBe(399);
			// The three batches, then the reload, told once.
			expect(host.loaded.slice(3).map(({ items }) => ids(items))).toEqual([ids(things(0, 200))]);
		});

		it('should go on with the next batch after the ones that came', async () => {
			await loaded150();
			host.list.reload();
			answer(host.calls[3], 0, 100, 400);
			answer(host.calls[4], 100, 100, 400);

			host.list.loadMore();

			expect(last().request).toEqual({ page: 5, pageSize: 50 });
		});

		it('should be done when the reload reaches the end', async () => {
			await openWith(30);
			host.list.reload();

			expect(asked()).toEqual(['a:1x50', 'a:1x100']);
			answer(last(), 0, 29, 29);

			expect(host.list.items()).toHaveLength(29);
			expect(host.list.done()).toBe(true);
		});

		it('should send the list to its error state when a page fails, as the first load does', async () => {
			await loaded150();
			host.list.reload();

			answer(host.calls[3], 0, 100, 400);
			host.calls[4].answer.error(new Error('down'));

			expect(host.list.error()).toBe(true);
			expect(host.list.reloading()).toBe(false);
			expect(host.list.items()).toEqual([]);
			// Only the three batches were told.
			expect(host.loaded).toHaveLength(3);
		});

		it('should start over as a first load when nothing is loaded, after a failure for example', async () => {
			await open();
			last().answer.error(new Error('down'));

			host.list.reload();

			expect(asked()).toEqual(['a:1x50', 'a:1x50']);
			expect(host.list.error()).toBe(false);
			expect(host.list.firstLoading()).toBe(true);
			answer(last(), 0, 50, 120);
			expect(host.list.items()).toHaveLength(50);
		});

		it('should not ask for more while it reloads', async () => {
			await loaded150();
			host.list.reload();

			host.list.loadMore();

			expect(host.calls).toHaveLength(5);
		});

		it('should take the place of a batch that is loading, for what is loaded so far', async () => {
			await openWith(400);
			host.list.loadMore();
			const loading = last();

			host.list.reload();

			expect(loading.answer.observed).toBe(false);
			expect(host.list.loadingMore()).toBe(false);
			expect(last().request).toEqual({ page: 1, pageSize: 100 });
			expect(host.calls).toHaveLength(3);
		});

		it('should take the place of a reload that is loading', async () => {
			await loaded150();
			host.list.reload();
			const old = host.calls.slice(3);

			host.list.reload();

			expect(old.every((call) => !call.answer.observed)).toBe(true);
			expect(asked().slice(5)).toEqual(['a:1x100', 'a:2x100']);
			answer(host.calls[5], 0, 100, 400);
			answer(host.calls[6], 100, 100, 400);
			expect(host.list.items()).toHaveLength(200);
			expect(host.loaded).toHaveLength(4);
		});

		it('should take the place of the first batch while it loads', async () => {
			await open();
			const first = last();

			host.list.reload();

			expect(first.answer.observed).toBe(false);
			expect(asked()).toEqual(['a:1x50', 'a:1x50']);
		});

		it('should clear a failed batch', async () => {
			await openWith(400);
			host.list.loadMore();
			last().answer.error(new Error('down'));

			host.list.reload();

			expect(host.list.moreError()).toBe(false);
			expect(last().request).toEqual({ page: 1, pageSize: 100 });
		});

		it('should drop the answer of a reload when the query changes', async () => {
			await openWith(400);
			host.list.reload();
			const old = last();

			host.filter.set('b');
			TestBed.tick();

			expect(old.answer.observed).toBe(false);
			expect(host.list.reloading()).toBe(false);
			expect(asked().slice(2)).toEqual(['b:1x50']);
		});
	});

	describe('reloading once the page was left (002 FR-049)', () => {
		let landed: Mock<() => void>;

		beforeEach(() => {
			landed = vi.fn<() => void>();
			TestBed.inject(LateChanges).landed.subscribe(landed);
		});

		it('should ask for nothing and hand the reload to the open page, once', () => {
			const fixture = TestBed.createComponent(Host);
			host = fixture.componentInstance;
			TestBed.tick();
			answer(last(), 0, 50, 120);
			fixture.destroy();

			host.list.reload();

			expect(asked()).toEqual(['a:1x50']);
			expect(landed).toHaveBeenCalledOnce();
		});

		it('should not tell anyone while its page is open', async () => {
			await openWith(120);

			host.list.reload();

			expect(asked()).toEqual(['a:1x50', 'a:1x100']);
			expect(landed).not.toHaveBeenCalled();
		});
	});

	describe('telling what was loaded', () => {
		/** How many items each call brought, and whether they are the whole list. */
		function told() {
			return host.loaded.map(({ items, whole }) => `${items.length}:${whole}`);
		}

		it('should tell after the first batch and after each next one, whole once the total is reached', async () => {
			await openWith(120);
			host.list.loadMore();
			answer(last(), 50, 50, 120);
			host.list.loadMore();
			answer(last(), 100, 20, 120);

			expect(told()).toEqual(['50:false', '100:false', '120:true']);
			expect(ids(host.loaded[2].items)).toEqual(ids(things(0, 120)));
		});

		it('should not be whole when a short batch leaves fewer items than the total', async () => {
			await openWith(120);
			host.list.loadMore();
			answer(last(), 50, 20, 120);

			expect(host.list.done()).toBe(true);
			expect(told()).toEqual(['50:false', '70:false']);
		});

		it('should not be whole when the batches brought different totals', async () => {
			await openWith(120);
			host.list.loadMore();
			answer(last(), 50, 50, 100);

			expect(told()).toEqual(['50:false', '100:false']);
		});

		it('should tell after a reload, whole when it reaches the total', async () => {
			await openWith(30);
			host.list.reload();
			answer(last(), 0, 29, 29);

			expect(told()).toEqual(['30:true', '29:true']);
		});

		it('should not be whole when the pages of a reload brought different totals', async () => {
			await openWith(150);
			host.list.loadMore();
			answer(last(), 50, 50, 150);
			host.list.loadMore();
			answer(last(), 100, 50, 150);

			host.list.reload();
			answer(host.calls[3], 0, 100, 151);
			answer(host.calls[4], 100, 50, 150);

			expect(told().at(-1)).toBe('150:false');
		});

		it('should compare the batches after a reload with the total of the reload', async () => {
			await openWith(120);
			host.list.reload();
			answer(last(), 0, 100, 110);

			host.list.loadMore();
			answer(last(), 100, 10, 110);

			expect(told().at(-1)).toBe('110:true');
		});

		it('should tell after the first load that a reload starts when the one before it failed', async () => {
			await openWith(120);
			host.list.reload();
			last().answer.error(new Error('down'));

			host.list.reload();
			answer(last(), 0, 50, 120);

			expect(told()).toEqual(['50:false', '50:false']);
		});
	});

	describe('the address', () => {
		it('should take page and pageSize out of the address, keeping the other params (FR-020)', async () => {
			await open('/?categoryId=x&page=3&pageSize=25');
			await settle();

			expect(router.url).toBe('/?categoryId=x');
		});

		it('should replace the history entry', async () => {
			const navigate = vi.spyOn(router, 'navigate');

			await open('/?page=3');
			await settle();

			expect(navigate).toHaveBeenCalledWith(
				[],
				expect.objectContaining({ queryParamsHandling: 'merge', replaceUrl: true }),
			);
		});

		it('should leave an address without them alone', async () => {
			const navigate = vi.spyOn(router, 'navigate');

			await open('/?categoryId=x');
			await settle();

			expect(navigate).not.toHaveBeenCalled();
			expect(router.url).toBe('/?categoryId=x');
		});

		it('should ask for the first batch whatever the address says', async () => {
			await open('/?page=3&pageSize=25');

			expect(asked()).toEqual(['a:1x50']);
		});
	});
});
