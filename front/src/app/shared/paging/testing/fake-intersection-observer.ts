/**
 * An `IntersectionObserver` for tests (jsdom has none): `stubGlobal('IntersectionObserver', FakeIntersectionObserver)`.
 * Tests say whether the observed elements are in view with `setVisible`. Observing an element notifies, as the real
 * one does, with what is in view at the time.
 */
export class FakeIntersectionObserver implements IntersectionObserver {
	static instances: FakeIntersectionObserver[] = [];
	private static visible = false;

	readonly root: Element | Document | null;
	readonly rootMargin: string;
	readonly scrollMargin = '';
	readonly thresholds: readonly number[] = [0];
	readonly observed = new Set<Element>();
	disconnected = false;

	constructor(
		private readonly callback: IntersectionObserverCallback,
		options: IntersectionObserverInit = {},
	) {
		this.root = options.root ?? null;
		this.rootMargin = options.rootMargin ?? '0px';
		FakeIntersectionObserver.instances.push(this);
	}

	/** Forgets the observers and puts the elements out of view. */
	static reset() {
		FakeIntersectionObserver.instances = [];
		FakeIntersectionObserver.visible = false;
	}

	/** Puts the observed elements in or out of view and notifies the observers that are watching. */
	static setVisible(visible: boolean) {
		FakeIntersectionObserver.visible = visible;
		for (const observer of FakeIntersectionObserver.instances) {
			if (!observer.disconnected) observer.notify([...observer.observed]);
		}
	}

	observe(target: Element) {
		this.observed.add(target);
		this.notify([target]);
	}

	unobserve(target: Element) {
		this.observed.delete(target);
	}

	disconnect() {
		this.observed.clear();
		this.disconnected = true;
	}

	takeRecords(): IntersectionObserverEntry[] {
		return [];
	}

	private notify(targets: Element[]) {
		const isIntersecting = FakeIntersectionObserver.visible;
		const entries = targets.map((target) => ({ target, isIntersecting }) as IntersectionObserverEntry);
		// Like the real one, it notifies after the current task.
		if (entries.length) queueMicrotask(() => !this.disconnected && this.callback(entries, this));
	}
}
