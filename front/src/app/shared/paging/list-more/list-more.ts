import { Component, computed, effect, ElementRef, input, Signal, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

/** What the component needs of an `InfiniteList`. */
export interface MoreSource {
	readonly items: Signal<readonly unknown[]>;
	readonly query: Signal<unknown>;
	readonly firstLoading: Signal<boolean>;
	readonly error: Signal<boolean>;
	readonly loadingMore: Signal<boolean>;
	readonly moreError: Signal<boolean>;
	readonly reloading: Signal<boolean>;
	readonly done: Signal<boolean>;
	loadMore(): void;
	retryMore(): void;
}

/**
 * The end of an infinite list, put after its rows inside the area that scrolls: asks for the next batch when the end
 * of the rows comes into view (also when the area is taller than the rows, and after each batch while it stays in
 * view), shows the batch loading and the failure with its retry, and takes the scroll back to the top when the query
 * changes.
 */
@Component({
	selector: 'app-list-more',
	templateUrl: './list-more.html',
	styleUrl: './list-more.scss',
	imports: [MatButtonModule, MatProgressSpinnerModule],
})
export class ListMore {
	readonly list = input.required<MoreSource>();
	/** The element that scrolls the rows. */
	readonly scroller = input.required<HTMLElement>();
	/** What the items are called, in the plural: "transações". */
	readonly itemsName = input.required<string>();

	private readonly sentinel = viewChild.required<ElementRef<HTMLElement>>('sentinel');
	private readonly observer = signal<IntersectionObserver | undefined>(undefined);

	/** A batch can be asked for: nothing loads, nothing failed and there is more. */
	private readonly canLoad = computed(() => {
		const list = this.list();
		return (
			!list.firstLoading() &&
			!list.error() &&
			!list.loadingMore() &&
			!list.moreError() &&
			!list.reloading() &&
			!list.done()
		);
	});

	constructor() {
		effect((onCleanup) => {
			const observer = new IntersectionObserver(
				(entries) => {
					if (entries[entries.length - 1]?.isIntersecting && this.canLoad()) this.list().loadMore();
				},
				// Asks a little before the end is reached.
				{ root: this.scroller(), rootMargin: '0px 0px 200px 0px' },
			);
			this.observer.set(observer);
			onCleanup(() => observer.disconnect());
		});

		// Observing again makes the browser say whether the end is in view now, which tells the next batch is needed
		// when it stays in view after the last one, and is not when the new rows pushed it away.
		effect(() => {
			const observer = this.observer();
			const sentinel = this.sentinel().nativeElement;
			this.list().items();
			if (!observer) return;
			observer.unobserve(sentinel);
			if (this.canLoad()) observer.observe(sentinel);
		});

		effect(() => {
			this.list().query();
			this.scroller().scrollTop = 0;
		});
	}
}
