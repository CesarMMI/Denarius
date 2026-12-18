import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FakeIntersectionObserver } from '../testing/fake-intersection-observer';
import { ListMore, MoreSource } from './list-more';

/** An infinite list whose state the test sets. */
class FakeList implements MoreSource {
	readonly items = signal<readonly unknown[]>([]);
	readonly query = signal<unknown>('a');
	readonly firstLoading = signal(false);
	readonly error = signal(false);
	readonly loadingMore = signal(false);
	readonly moreError = signal(false);
	readonly reloading = signal(false);
	readonly done = signal(false);
	readonly loadMore = vi.fn();
	readonly retryMore = vi.fn();
}

@Component({
	imports: [ListMore],
	template: `<div #scroller class="rows">
		<app-list-more [list]="list" [scroller]="scroller" itemsName="transações" />
	</div>`,
})
class Host {
	readonly list = new FakeList();
}

describe('ListMore', () => {
	let fixture: ComponentFixture<Host>;
	let list: FakeList;
	let element: HTMLElement;

	beforeEach(async () => {
		vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
		FakeIntersectionObserver.reset();
		fixture = TestBed.createComponent(Host);
		list = fixture.componentInstance.list;
		element = fixture.nativeElement;
		await fixture.whenStable();
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		FakeIntersectionObserver.reset();
	});

	/** Lets the observer notify (it does after the current task) and the effects run. */
	async function settle() {
		await new Promise((resolve) => setTimeout(resolve));
		await fixture.whenStable();
	}

	async function scrollIntoView() {
		FakeIntersectionObserver.setVisible(true);
		await settle();
	}

	describe('reaching the end of the rows', () => {
		it('should watch the end of the rows inside the area that scrolls, with a margin', () => {
			const [observer] = FakeIntersectionObserver.instances;

			expect(observer.root).toBe(element.querySelector('.rows'));
			expect(observer.rootMargin).not.toBe('0px');
			expect([...observer.observed]).toHaveLength(1);
			expect(element.contains([...observer.observed][0])).toBe(true);
		});

		it('should ask for the next batch when the end is in view (FR-014)', async () => {
			await scrollIntoView();

			expect(list.loadMore).toHaveBeenCalledTimes(1);
		});

		it('should not ask while the end is out of view', async () => {
			await settle();

			expect(list.loadMore).not.toHaveBeenCalled();
		});

		it('should ask again after a batch lands if the end is still in view, as a tall window needs', async () => {
			await scrollIntoView();
			expect(list.loadMore).toHaveBeenCalledTimes(1);

			list.loadingMore.set(true);
			await settle();
			list.items.set(Array.from({ length: 50 }));
			list.loadingMore.set(false);
			await settle();

			expect(list.loadMore).toHaveBeenCalledTimes(2);
		});

		it('should not ask again after a batch lands if the end went out of view', async () => {
			await scrollIntoView();

			list.loadingMore.set(true);
			await settle();
			FakeIntersectionObserver.setVisible(false);
			list.items.set(Array.from({ length: 50 }));
			list.loadingMore.set(false);
			await settle();

			expect(list.loadMore).toHaveBeenCalledTimes(1);
		});

		it.each([
			['the first batch loads', (l: FakeList) => l.firstLoading.set(true)],
			['a batch loads', (l: FakeList) => l.loadingMore.set(true)],
			['a reload loads', (l: FakeList) => l.reloading.set(true)],
			['the list failed', (l: FakeList) => l.error.set(true)],
			['a batch failed', (l: FakeList) => l.moreError.set(true)],
			['the list is done', (l: FakeList) => l.done.set(true)],
		])('should not ask while %s, even with the end in view', async (_, set) => {
			set(list);
			await settle();

			await scrollIntoView();

			expect(list.loadMore).not.toHaveBeenCalled();
		});

		it('should ask once the list can load again', async () => {
			list.firstLoading.set(true);
			await settle();
			await scrollIntoView();
			expect(list.loadMore).not.toHaveBeenCalled();

			list.firstLoading.set(false);
			await settle();

			expect(list.loadMore).toHaveBeenCalledTimes(1);
		});

		it('should stop watching when it goes away', () => {
			fixture.destroy();

			expect(FakeIntersectionObserver.instances).toHaveLength(1);
			expect(FakeIntersectionObserver.instances.every((observer) => observer.disconnected)).toBe(true);
		});
	});

	describe('the next batch loading', () => {
		it('should show an indicator after the last row only while it loads (FR-015)', async () => {
			expect(element.querySelector('mat-progress-spinner')).toBeNull();

			list.loadingMore.set(true);
			await settle();

			const spinner = element.querySelector('mat-progress-spinner');
			expect(spinner).not.toBeNull();
			expect(spinner?.getAttribute('aria-label')).toBe('Carregando mais transações');

			list.loadingMore.set(false);
			await settle();
			expect(element.querySelector('mat-progress-spinner')).toBeNull();
		});
	});

	describe('a failed batch', () => {
		beforeEach(async () => {
			list.moreError.set(true);
			await settle();
		});

		function retry() {
			return [...element.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Tentar de novo');
		}

		it('should say it and offer to try again (FR-016)', () => {
			expect(element.textContent).toContain('Não foi possível carregar mais transações.');
			expect(retry()).toBeDefined();
		});

		it('should ask for the batch again on "Tentar de novo"', () => {
			retry()?.click();

			expect(list.retryMore).toHaveBeenCalledTimes(1);
			expect(list.loadMore).not.toHaveBeenCalled();
		});

		it('should go away with the failure', async () => {
			list.moreError.set(false);
			await settle();

			expect(element.textContent).not.toContain('Não foi possível');
			expect(retry()).toBeUndefined();
		});
	});

	it('should say nothing when all is well', () => {
		expect(element.textContent?.trim()).toBe('');
		expect(element.querySelector('button')).toBeNull();
	});

	describe('a new query', () => {
		it('should scroll the rows back to the top (FR-017)', async () => {
			const rows = element.querySelector<HTMLElement>('.rows')!;
			rows.scrollTop = 300;

			list.query.set('b');
			await settle();

			expect(rows.scrollTop).toBe(0);
		});

		it('should leave the scroll alone when the query stays', async () => {
			const rows = element.querySelector<HTMLElement>('.rows')!;
			rows.scrollTop = 300;

			list.items.set(Array.from({ length: 50 }));
			await settle();

			expect(rows.scrollTop).toBe(300);
		});
	});
});
