import { inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject } from 'rxjs';

/** Tells the page that is open about a change the API accepted after the page that asked for it was left. */
@Injectable({
	providedIn: 'root',
})
export class LateChanges {
	private readonly subject = new Subject<void>();
	readonly landed: Observable<void> = this.subject.asObservable();

	notify() {
		this.subject.next();
	}
}

/** Reloads this page on every late change, as what it shows may be out of date. Must be called in an injection context. */
export function reloadOnLateChange(reload: () => void) {
	inject(LateChanges)
		.landed.pipe(takeUntilDestroyed())
		.subscribe(() => reload());
}
