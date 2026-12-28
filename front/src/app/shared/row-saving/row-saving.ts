import { HttpErrorResponse } from '@angular/common/http';
import { inject, Signal, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { finalize, Observable, tap } from 'rxjs';

export interface SavedMessage {
	text: string;
	/** In milliseconds. */
	duration: number;
}

export interface RowSavingOptions {
	/** Reads the list of the page again, after a change the API accepted. */
	reload: () => void;
	/** What to say of a refusal that the API gives no reason for. */
	failed: string;
}

export interface RowSaving {
	/** How many undone deletions are being restored; they may overlap. */
	readonly restoring: Signal<number>;
	/**
	 * The request, showing the outcome: on success the message and a reload, on refusal the error. A message that depends
	 * on the page is asked for only when the API accepts.
	 */
	save(request: Observable<unknown>, done: string | (() => SavedMessage)): Observable<unknown>;
	/** Sends the request that creates a deleted row again, showing the outcome as `save` does. */
	restore(request: Observable<unknown>, done: string, failed?: string): void;
	/** The reason the API gives for a refusal, or `failed` without one. */
	showError(error: HttpErrorResponse, failed: string): void;
}

/** How a page creates, edits and restores the rows of its list. Must be called in an injection context. */
export function rowSaving(options: RowSavingOptions): RowSaving {
	const snackBar = inject(MatSnackBar);
	const restoring = signal(0);

	function showError(error: HttpErrorResponse, failed: string) {
		snackBar.open(error.error?.detail ?? failed, 'Fechar', { duration: 5000 });
	}

	function save(request: Observable<unknown>, done: string | (() => SavedMessage), failed = options.failed) {
		return request.pipe(
			tap({
				next: () => {
					const { text, duration } = typeof done === 'string' ? { text: done, duration: 3000 } : done();
					snackBar.open(text, undefined, { duration });
					options.reload();
				},
				error: (error: HttpErrorResponse) => showError(error, failed),
			}),
		);
	}

	function restore(request: Observable<unknown>, done: string, failed?: string) {
		restoring.update((count) => count + 1);
		save(request.pipe(finalize(() => restoring.update((count) => count - 1))), done, failed)
			// save() already showed the error.
			.subscribe({ error: () => undefined });
	}

	return { restoring: restoring.asReadonly(), save, restore, showError };
}
